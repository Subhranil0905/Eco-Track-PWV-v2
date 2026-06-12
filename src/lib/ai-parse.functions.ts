import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { computeEmissions } from "./emissions";

const SYSTEM = `You parse plain-text descriptions of daily activities into structured carbon-emission entries.

Return ONLY a JSON object with this exact shape:
{ "activities": [
  { "category": "transport" | "electricity" | "food" | "purchase",
    "sub_type": string,
    "activity_value": number,
    "summary": string }
] }

Allowed sub_types:
- transport: gasoline_car, diesel_car, public_bus, train, flight_short, flight_long, bike, walk
- electricity: kwh
- food: meal_high_meat, meal_medium_meat, meal_vegetarian, meal_vegan
- purchase: clothing, electronics, services, smartphone, laptop

Units:
- transport: km
- electricity: kWh
- food: number of meals
- purchase: USD spend (or 1 for smartphone/laptop)

Rules:
- A single user message may describe MULTIPLE activities — return one entry per activity.
- "Chicken biryani" / "biryani" / "meat curry" -> meal_medium_meat (1 meal).
- "Chicken/beef/mutton heavy meal" -> meal_high_meat (1 meal).
- Currency: treat ₹/INR amounts as roughly USD/82 (so ₹2000 ≈ $24). $ stays as-is.
- "Took the bus to work" without distance -> public_bus, 8 km (typical commute).
- "Flew Delhi to Mumbai" -> flight_short, 1150 km. International long-haul -> flight_long, 8000 km.
- "Used AC for 6 hours" -> electricity, ~9 kWh (1.5 kW unit).
- "Bought a t-shirt" without price -> clothing, 20 (USD).
- If input is not a loggable activity, return { "activities": [] }.
- summary is a short human confirmation like "Drove 20 km (gasoline car)".`;

const Output = z.object({
  activities: z.array(z.object({
    category: z.enum(["transport", "electricity", "food", "purchase"]),
    sub_type: z.string().min(1),
    activity_value: z.number().nonnegative(),
    summary: z.string(),
  })).default([]),
});

function extractJson(raw: string): unknown {
  let s = raw.replace(/```json\s*/gi, "").replace(/```\s*/g, "").trim();
  const start = s.search(/[\{\[]/);
  if (start === -1) throw new Error("AI returned no JSON");
  const last = s.lastIndexOf(s[start] === "[" ? "]" : "}");
  if (last === -1) throw new Error("AI returned truncated JSON");
  s = s.substring(start, last + 1);
  try { return JSON.parse(s); }
  catch {
    s = s.replace(/,\s*}/g, "}").replace(/,\s*]/g, "]");
    return JSON.parse(s);
  }
}

export const parseActivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ text: z.string().min(1).max(500) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { gatewayChat } = await import("./ai-gateway.server");

    const content = await gatewayChat({
      jsonMode: true,
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: data.text },
      ],
    });

    let parsed;
    try {
      const raw = extractJson(content);
      // Tolerate single-object responses
      const normalized = Array.isArray(raw) ? { activities: raw }
        : (raw as { activities?: unknown }).activities ? raw
        : { activities: [raw] };
      parsed = Output.parse(normalized);
    } catch (e) {
      throw new Error("AI returned invalid JSON: " + (e as Error).message);
    }

    const { data: profile } = await supabase
      .from("user_profiles")
      .select("grid_factor")
      .eq("user_id", userId)
      .maybeSingle();
    const grid = Number(profile?.grid_factor ?? 0.475);

    const activities = parsed.activities.flatMap((a) => {
      try {
        const { ef, emissions, unit } = computeEmissions(a.category, a.sub_type, a.activity_value, grid);
        return [{
          category: a.category,
          sub_type: a.sub_type,
          activity_value: a.activity_value,
          unit, ef, emissions,
          summary: a.summary,
        }];
      } catch { return []; }
    });

    return { activities, raw_input: data.text };
  });
