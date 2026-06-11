import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const generateInsight = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const since = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10);
    const { data: rows } = await supabase
      .from("activities")
      .select("category, calculated_emissions, activity_date")
      .eq("user_id", userId)
      .gte("activity_date", since);

    if (!rows || rows.length === 0) {
      return { insight: "Log a few activities and I'll give you a personalized insight." };
    }

    const byCat: Record<string, number> = {};
    let total = 0;
    for (const r of rows) {
      const v = Number(r.calculated_emissions);
      byCat[r.category] = (byCat[r.category] ?? 0) + v;
      total += v;
    }
    const breakdown = Object.entries(byCat)
      .map(([k, v]) => `${k}: ${v.toFixed(1)} kg (${((v / total) * 100).toFixed(0)}%)`)
      .join(", ");

    const { gatewayChat } = await import("./ai-gateway.server");
    const text = await gatewayChat({
      model: "google/gemini-2.5-flash",
      messages: [
        {
          role: "system",
          content:
            "You are a warm, direct climate coach. Give ONE concrete, personalized insight in 2 sentences max. No platitudes. Mention the biggest lever and a specific action.",
        },
        {
          role: "user",
          content: `My last 7 days: ${total.toFixed(1)} kg CO2e total. Breakdown — ${breakdown}.`,
        },
      ],
    });

    return { insight: text.trim() };
  });
