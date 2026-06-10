import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const getActiveGoal = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: goal } = await supabase
      .from("goals")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!goal) return { goal: null, progress: null };

    const start = goal.period_start as string;
    const { data: rows } = await supabase
      .from("activities")
      .select("calculated_emissions, category")
      .eq("user_id", userId)
      .gte("activity_date", start);

    const filtered = goal.category
      ? (rows ?? []).filter((r) => r.category === goal.category)
      : (rows ?? []);
    const used = filtered.reduce((s, r) => s + Number(r.calculated_emissions), 0);
    return { goal, progress: { used, target: Number(goal.target_kg) } };
  });

export const setGoal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        target_kg: z.number().positive().max(100000),
        category: z.enum(["transport", "electricity", "food", "purchase"]).nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // abandon existing active
    await supabase
      .from("goals")
      .update({ status: "abandoned" })
      .eq("user_id", userId)
      .eq("status", "active");

    const { data: row, error } = await supabase
      .from("goals")
      .insert({
        user_id: userId,
        target_kg: data.target_kg,
        category: data.category ?? null,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });
