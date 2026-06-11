import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const generateEcoTwin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const since = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
    const { data: rows } = await supabase
      .from("activities")
      .select("category, calculated_emissions")
      .eq("user_id", userId)
      .gte("activity_date", since);

    if (!rows || rows.length === 0) {
      return {
        you_kg: 0,
        twin_kg: 0,
        delta: 0,
        message: "Log a week of activities and meet your EcoTwin — the version of you living lighter.",
      };
    }

    const total = rows.reduce((s, r) => s + Number(r.calculated_emissions), 0);
    const byCat: Record<string, number> = {};
    for (const r of rows) byCat[r.category] = (byCat[r.category] ?? 0) + Number(r.calculated_emissions);

    // Twin: assume 35% lighter overall — top category gets 50% cut
    const top = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "transport";
    const twinTotal = total * 0.65;

    let message = `Your EcoTwin would emit ${twinTotal.toFixed(0)} kg this month by cutting ${top} in half. That's ${(total - twinTotal).toFixed(0)} kg saved.`;
    try {
      const { gatewayChat } = await import("./ai-gateway.server");
      message = (await gatewayChat({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "system",
            content:
              "You write 2 sentences from the user's 'EcoTwin' — an alternate version of them living more sustainably. Speak in first person ('I'). Be warm, specific, and aspirational. Mention the single biggest change.",
          },
          {
            role: "user",
            content: `Last 30 days: ${total.toFixed(0)} kg CO₂e. Biggest category: ${top}. Twin total: ${twinTotal.toFixed(0)} kg by halving ${top}.`,
          },
        ],
      })).trim() || message;
    } catch {
      // fall back
    }

    return {
      you_kg: Number(total.toFixed(1)),
      twin_kg: Number(twinTotal.toFixed(1)),
      delta: Number((total - twinTotal).toFixed(1)),
      message,
    };
  });
