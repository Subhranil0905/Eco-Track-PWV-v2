import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const SCENARIO_IDS = [
  "go_vegetarian",
  "go_vegan",
  "ev_switch",
  "bike_commute",
  "transit_commute",
  "cut_flights",
  "cut_electricity_20",
] as const;

export type ScenarioId = (typeof SCENARIO_IDS)[number];

const Input = z.object({
  scenarios: z.array(z.enum(SCENARIO_IDS)).min(1).max(SCENARIO_IDS.length),
});

const SCENARIO_LABEL: Record<ScenarioId, string> = {
  go_vegetarian: "Go vegetarian",
  go_vegan: "Go vegan",
  ev_switch: "Switch to EV",
  bike_commute: "Bike to work 3 days/week",
  transit_commute: "Take public transit",
  cut_flights: "One less flight per year",
  cut_electricity_20: "Cut electricity by 20%",
};

const DIET_EF: Record<string, number> = {
  high_meat: 7.2, medium_meat: 4.7, vegetarian: 3.2, vegan: 2.0,
  meat: 4.7, omnivore: 4.7,
};

const TRANSPORT_EF_MAP: Record<string, number> = {
  gasoline_car: 0.170, diesel_car: 0.165, public_bus: 0.090, train: 0.035,
  bike: 0, walk: 0,
};

export const simulateScenarios = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => Input.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const since = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);

    const [{ data: rows }, { data: profile }] = await Promise.all([
      supabase
        .from("activities")
        .select("category, sub_type, calculated_emissions, activity_value, unit")
        .eq("user_id", userId)
        .gte("activity_date", since),
      supabase
        .from("user_profiles")
        .select("diet_styles, transport_modes, grid_factor, monthly_kwh")
        .eq("user_id", userId)
        .maybeSingle(),
    ]);

    const all = rows ?? [];
    const totalMonthly = all.reduce((s, r) => s + Number(r.calculated_emissions), 0);

    // Category totals from last 30 days
    const totals = {
      food: all.filter(r => r.category === "food").reduce((s, r) => s + Number(r.calculated_emissions), 0),
      transport: all.filter(r => r.category === "transport").reduce((s, r) => s + Number(r.calculated_emissions), 0),
      electricity: all.filter(r => r.category === "electricity").reduce((s, r) => s + Number(r.calculated_emissions), 0),
      flights: all.filter(r => r.category === "transport" && r.sub_type.startsWith("flight")).reduce((s, r) => s + Number(r.calculated_emissions), 0),
      car: all.filter(r => r.category === "transport" && (r.sub_type === "gasoline_car" || r.sub_type === "diesel_car")).reduce((s, r) => s + Number(r.calculated_emissions), 0),
    };

    // Distance proxies
    const carKm30 = all.filter(r => r.category === "transport" && (r.sub_type === "gasoline_car" || r.sub_type === "diesel_car"))
      .reduce((s, r) => s + Number(r.activity_value), 0);
    const dailyCarKm = carKm30 > 0 ? carKm30 / 30 : 12; // default 12 km/day commute
    const elec30 = all.filter(r => r.category === "electricity").reduce((s, r) => s + Number(r.activity_value), 0);
    const monthlyKwh = elec30 > 0 ? elec30 : Number(profile?.monthly_kwh ?? 300);
    const gridEF = Number(profile?.grid_factor ?? 0.475);

    // Diet baseline: derive EF from logged food (per meal -> per day assuming 3 meals)
    const foodMeals = all.filter(r => r.category === "food").reduce((s, r) => s + Number(r.activity_value), 0);
    const foodKg = totals.food;
    const inferredMealEF = foodMeals > 0 ? foodKg / foodMeals : null;
    const dietList: string[] = profile?.diet_styles ?? ["medium_meat"];
    const profileDietEF = Math.max(...dietList.map(d => DIET_EF[d] ?? 4.7));
    // Convert meal EF to daily (~3 meals/day) when available, else profile
    const currentDailyDietEF = inferredMealEF !== null ? inferredMealEF * 3 : profileDietEF;
    const isVegetarianAlready = dietList.includes("vegetarian") || dietList.includes("vegan");
    const isVeganAlready = dietList.includes("vegan");

    // Per-scenario monthly savings (kg / 30 days)
    const breakdown: Record<ScenarioId, number> = {
      go_vegetarian: 0, go_vegan: 0, ev_switch: 0, bike_commute: 0,
      transit_commute: 0, cut_flights: 0, cut_electricity_20: 0,
    };

    if (data.scenarios.includes("go_vegetarian") && !isVegetarianAlready) {
      breakdown.go_vegetarian = Math.max(0, 30 * (currentDailyDietEF - 3.2));
    }
    if (data.scenarios.includes("go_vegan") && !isVeganAlready) {
      breakdown.go_vegan = Math.max(0, 30 * (currentDailyDietEF - 2.0));
    }
    // If both selected, take the deeper change (vegan) only
    if (data.scenarios.includes("go_vegan") && data.scenarios.includes("go_vegetarian")) {
      breakdown.go_vegetarian = 0;
    }

    if (data.scenarios.includes("ev_switch")) {
      const efIce = 0.170;
      const efEV = 0.18 * gridEF;
      const km30 = carKm30 > 0 ? carKm30 : dailyCarKm * 30;
      breakdown.ev_switch = Math.max(0, km30 * (efIce - efEV));
    }

    const userModes: string[] = profile?.transport_modes ?? ["gasoline_car"];
    const currentMode = userModes[0] ?? "gasoline_car";
    const efCurrentMode = TRANSPORT_EF_MAP[currentMode] ?? 0.170;

    if (data.scenarios.includes("bike_commute")) {
      // 3 days/week ≈ 12.85 commute-days/month
      breakdown.bike_commute = Math.max(0, 12.85 * dailyCarKm * efCurrentMode);
    }
    if (data.scenarios.includes("transit_commute")) {
      // ~21.4 commute-days/month, transit ~0.062 kg/km lower than car
      breakdown.transit_commute = Math.max(0, 21.4 * dailyCarKm * (efCurrentMode - 0.062));
    }
    // If both bike & transit selected, prefer bike (deeper); zero out transit duplicate
    if (data.scenarios.includes("bike_commute") && data.scenarios.includes("transit_commute")) {
      breakdown.transit_commute = 0;
    }

    if (data.scenarios.includes("cut_flights")) {
      const d_flight = 1200, ef_flight = 0.245;
      breakdown.cut_flights = (d_flight * ef_flight * 1.9) / 12;
    }

    if (data.scenarios.includes("cut_electricity_20")) {
      const elecKg30 = totals.electricity > 0 ? totals.electricity : monthlyKwh * gridEF;
      breakdown.cut_electricity_20 = 0.20 * elecKg30;
    }

    const monthlySavings = Object.values(breakdown).reduce((a, b) => a + b, 0);
    const projectedMonthly = Math.max(0, totalMonthly - monthlySavings);
    const annualSavings = monthlySavings * 12;

    // Carbon score (0-100): improvement vs typical baseline 660 kg/month
    const BASELINE = 660;
    const scoreBefore = Math.max(0, Math.min(100, Math.round(100 - (totalMonthly / BASELINE) * 100)));
    const scoreAfter = Math.max(0, Math.min(100, Math.round(100 - (projectedMonthly / BASELINE) * 100)));

    // Forecast curve (monthly emissions over 12 months, linear adoption month 1)
    const forecast = [0, 1, 3, 6, 12].map((m) => ({
      month: m,
      kg: m === 0 ? totalMonthly : projectedMonthly,
      label: m === 0 ? "Now" : m === 1 ? "30 days" : m === 3 ? "90 days" : m === 6 ? "6 months" : "1 year",
    }));

    // Equivalents
    const trees = annualSavings / 21; // kg CO2/year per mature tree
    const carsRemoved = annualSavings / 4600; // avg car emits 4.6 t/yr
    const homesPowered = annualSavings / 4000;

    return {
      currentMonthly: totalMonthly,
      projectedMonthly,
      monthlySavings,
      annualSavings,
      scoreBefore,
      scoreAfter,
      breakdown: Object.entries(breakdown)
        .filter(([_, v]) => v > 0.01)
        .map(([id, v]) => ({ id: id as ScenarioId, label: SCENARIO_LABEL[id as ScenarioId], kg: v }))
        .sort((a, b) => b.kg - a.kg),
      forecast,
      equivalents: {
        trees: Math.max(0, trees),
        cars: Math.max(0, carsRemoved),
        homes: Math.max(0, homesPowered),
      },
      hasData: all.length > 0,
    };
  });

// Backwards-compatible single-scenario fn (kept so existing imports don't break)
export const simulateScenario = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ scenario: z.enum(SCENARIO_IDS) }).parse(d))
  .handler(async () => ({ label: "", category: "", reduction_30d: 0, annual: 0, currentTotal: 0, narrative: "" }));
