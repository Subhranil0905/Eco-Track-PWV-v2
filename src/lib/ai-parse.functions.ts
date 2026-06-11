import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { computeEmissions } from "./emissions";

const SYSTEM = `You parse plain-text descriptions of daily activities into a structured carbon-emission entry.

Return ONLY a JSON object with this exact shape:
{ "category": "transport" | "electricity" | "food" | "purchase",
  "sub_type": string,
  "activity_value": number,
  "summary": string }

Allowed sub_types:
- transport: gasoline_car, diesel_car, public_bus, train, flight_short, flight_long, bike, walk
- electricity: kwh
- food: meal_high_meat, meal_medium_meat, meal_vegetarian, meal_vegan
- purchase: clothing, electronics, services, smartphone, laptop

Rules:
- activity_value units: transport=km, electricity=kWh, food=number of meals, purchase=USD spend (or 1 for smartphone/laptop).
- If ambiguous, pick the most likely option and set a clear "summary".
- If the input is not a loggable activity, return { "category": "transport", "sub_type": "walk", "activity_value": 0, "summary": "I couldn't recognize an activity. Try: 'drove 12 km' or '2 vegetarian meals'." }
- summary is a short human confirmation, e.g. "Drove 12 km (gasoline car)".`;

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

    let parsed: { category: string; sub_type: string; activity_value: number; summary: string };
    try {
      parsed = JSON.parse(content);
    } catch {
      throw new Error("AI returned invalid JSON");
    }

    const { data: profile } = await supabase
      .from("user_profiles")
      .select("grid_factor")
      .eq("user_id", userId)
      .maybeSingle();
    const grid = Number(profile?.grid_factor ?? 0.475);

    try {
      const { ef, emissions, unit } = computeEmissions(
        parsed.category,
        parsed.sub_type,
        Number(parsed.activity_value) || 0,
        grid,
      );
      return {
        category: parsed.category,
        sub_type: parsed.sub_type,
        activity_value: Number(parsed.activity_value) || 0,
        unit,
        ef,
        emissions,
        summary: parsed.summary,
        raw_input: data.text,
      };
    } catch (e) {
      throw new Error("Couldn't compute emissions: " + (e as Error).message);
    }
  });
