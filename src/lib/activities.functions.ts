import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { computeEmissions } from "./emissions";

const LogInput = z.object({
  category: z.enum(["transport", "electricity", "food", "purchase"]),
  sub_type: z.string().min(1).max(64),
  activity_value: z.number().positive().max(1_000_000),
  raw_input: z.string().max(500).optional(),
  source: z.enum(["manual", "ai"]).default("manual"),
  activity_date: z.string().optional(),
});

export const logActivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => LogInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Get user grid factor
    const { data: profile } = await supabase
      .from("user_profiles")
      .select("grid_factor")
      .eq("user_id", userId)
      .maybeSingle();

    const grid = Number(profile?.grid_factor ?? 0.475);
    const { ef, emissions, unit } = computeEmissions(
      data.category,
      data.sub_type,
      data.activity_value,
      grid,
    );

    const { data: row, error } = await supabase
      .from("activities")
      .insert({
        user_id: userId,
        category: data.category,
        sub_type: data.sub_type,
        raw_input: data.raw_input ?? null,
        activity_value: data.activity_value,
        unit,
        emission_factor: ef,
        calculated_emissions: emissions,
        source: data.source,
        activity_date: data.activity_date ?? new Date().toISOString().slice(0, 10),
      })
      .select()
      .single();

    if (error) {
      console.error("[logActivity] insert failed:", error.message, "user=", userId);
      throw new Error(error.message);
    }
    console.log(`[logActivity] saved ${data.category}/${data.sub_type} = ${emissions.toFixed(2)}kg for user=${userId}`);

    // Fire-and-forget: milestone notification on round counts (10, 25, 50, 100, ...)
    try {
      const { count } = await supabase
        .from("activities")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId);
      const milestones = new Set([10, 25, 50, 100, 250, 500, 1000]);
      if (count && milestones.has(count)) {
        await supabase.from("notifications").insert({
          user_id: userId,
          type: "milestone",
          title: `${count} activities logged 🏆`,
          body: "Consistency is the whole game. Keep going — your insights get sharper every week.",
          action_url: "/insights",
        });
      }
    } catch { /* non-fatal */ }

    return row;
  });

export const deleteActivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("activities").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
