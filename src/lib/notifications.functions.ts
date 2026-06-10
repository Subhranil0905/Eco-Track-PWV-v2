import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const listNotifications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("notifications")
      .select("id, type, title, body, action_url, read_at, created_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    const unread = (data ?? []).filter((n) => !n.read_at).length;
    return { items: data ?? [], unread };
  });

export const markAllRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await context.supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", context.userId)
      .is("read_at", null);
    return { ok: true };
  });

export const deleteNotification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await context.supabase.from("notifications").delete().eq("id", data.id);
    return { ok: true };
  });

// Generate a weekly recap notification (idempotent — only if no recap exists this week).
export const generateWeeklyRecap = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const weekAgo = new Date(Date.now() - 7 * 86400_000);
    const prevWeekAgo = new Date(Date.now() - 14 * 86400_000);

    // Skip if a recap was made in the last 6 days
    const { data: existing } = await supabase
      .from("notifications")
      .select("id")
      .eq("user_id", userId)
      .eq("type", "weekly_recap")
      .gte("created_at", new Date(Date.now() - 6 * 86400_000).toISOString())
      .limit(1);
    if (existing && existing.length > 0) return { created: false };

    const { data: rows } = await supabase
      .from("activities")
      .select("calculated_emissions, activity_date")
      .eq("user_id", userId)
      .gte("activity_date", prevWeekAgo.toISOString().slice(0, 10));

    if (!rows || rows.length === 0) return { created: false };

    const cutoff = weekAgo.toISOString().slice(0, 10);
    const thisWeek = rows.filter((r) => r.activity_date >= cutoff).reduce((s, r) => s + Number(r.calculated_emissions), 0);
    const prevWeek = rows.filter((r) => r.activity_date < cutoff).reduce((s, r) => s + Number(r.calculated_emissions), 0);

    let title: string;
    let body: string;
    if (prevWeek > 0) {
      const deltaPct = ((thisWeek - prevWeek) / prevWeek) * 100;
      if (deltaPct <= -3) {
        title = `Down ${Math.abs(deltaPct).toFixed(0)}% this week 🎉`;
        body = `${thisWeek.toFixed(1)} kg vs ${prevWeek.toFixed(1)} kg last week. Keep the streak going.`;
      } else if (deltaPct >= 3) {
        title = `Up ${deltaPct.toFixed(0)}% this week`;
        body = `${thisWeek.toFixed(1)} kg vs ${prevWeek.toFixed(1)} kg last week. Tap to see what's driving it.`;
      } else {
        title = "Steady week";
        body = `${thisWeek.toFixed(1)} kg this week — nearly flat vs last week.`;
      }
    } else {
      title = "Your first week tracked";
      body = `${thisWeek.toFixed(1)} kg CO₂e logged. Next week you'll see a comparison.`;
    }

    await supabase.from("notifications").insert({
      user_id: userId,
      type: "weekly_recap",
      title,
      body,
      action_url: "/insights",
    });

    // Best-effort push
    try {
      const { sendPushToUser } = await import("./push.server");
      await sendPushToUser(userId, { title, body, url: "/insights", tag: "weekly_recap" });
    } catch {}
    return { created: true };
  });
