import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const Input = z.object({
  scenario: z.enum([
    "go_vegetarian",
    "go_vegan",
    "ev_switch",
    "bike_commute",
    "transit_commute",
    "cut_flights",
    "cut_electricity_20",
  ]),
});

const REDUCTIONS: Record<z.infer<typeof Input>["scenario"], { category: string; factor: number; label: string }> = {
  go_vegetarian:    { category: "food",        factor: 0.45, label: "Switch to vegetarian meals" },
  go_vegan:         { category: "food",        factor: 0.65, label: "Switch to a vegan diet" },
  ev_switch:        { category: "transport",   factor: 0.55, label: "Switch your car to electric" },
  bike_commute:     { category: "transport",   factor: 0.40, label: "Bike your commute 3 days/week" },
  transit_commute:  { category: "transport",   factor: 0.30, label: "Take public transit to work" },
  cut_flights:      { category: "transport",   factor: 0.20, label: "Cut one flight per year" },
  cut_electricity_20: { category: "electricity", factor: 0.20, label: "Reduce electricity use 20%" },
};

export const simulateScenario = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => Input.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const since = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
    const { data: rows } = await supabase
      .from("activities")
      .select("category, calculated_emissions")
      .eq("user_id", userId)
      .gte("activity_date", since);

    const cfg = REDUCTIONS[data.scenario];
    const catKg = (rows ?? [])
      .filter((r) => r.category === cfg.category)
      .reduce((s, r) => s + Number(r.calculated_emissions), 0);
    const totalKg = (rows ?? []).reduce((s, r) => s + Number(r.calculated_emissions), 0);

    const reductionKg = catKg * cfg.factor;
    const annualKg = reductionKg * 12;

    let narrative = `Over 30 days you'd cut ~${reductionKg.toFixed(1)} kg CO₂e — about ${annualKg.toFixed(0)} kg per year.`;
    try {
      const { gatewayChat } = await import("./ai-gateway.server");
      narrative = (await gatewayChat({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "system",
            content:
              "You are a climate coach. In 2 sentences max, explain the impact in a vivid, relatable way. Mention one trade-off honestly. No platitudes.",
          },
          {
            role: "user",
            content: `Scenario: ${cfg.label}. Their last 30 days in ${cfg.category}: ${catKg.toFixed(1)} kg. Projected annual savings: ${annualKg.toFixed(0)} kg CO₂e.`,
          },
        ],
      })).trim() || narrative;
    } catch {
      // fall back to deterministic narrative
    }

    return {
      label: cfg.label,
      category: cfg.category,
      reduction_30d: reductionKg,
      annual: annualKg,
      currentTotal: totalKg,
      narrative,
    };
  });
