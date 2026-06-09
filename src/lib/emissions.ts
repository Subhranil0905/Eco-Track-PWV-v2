// Carbon accounting engine — emission factors (kg CO2e per unit)
export const TRANSPORT_EF: Record<string, { ef: number; unit: string; label: string }> = {
  gasoline_car:      { ef: 0.170, unit: "km", label: "Gasoline car" },
  diesel_car:        { ef: 0.165, unit: "km", label: "Diesel car" },
  public_bus:        { ef: 0.090, unit: "km", label: "Bus" },
  train:             { ef: 0.035, unit: "km", label: "Train" },
  flight_short:      { ef: 0.245 * 1.9, unit: "km", label: "Flight (short-haul)" },
  flight_long:       { ef: 0.150 * 1.9, unit: "km", label: "Flight (long-haul)" },
  bike:              { ef: 0, unit: "km", label: "Bike" },
  walk:              { ef: 0, unit: "km", label: "Walk" },
};

export const GRID_EF: Record<string, number> = {
  india: 0.716,
  us_grid: 0.371,
  eu_grid: 0.230,
  global_avg: 0.475,
};

export const DIET_DAILY: Record<string, number> = {
  high_meat: 7.2,
  medium_meat: 4.7,
  vegetarian: 3.2,
  vegan: 2.0,
};

export const FOOD_MEAL_EF: Record<string, { ef: number; label: string }> = {
  meal_high_meat: { ef: 3.5, label: "Meat-heavy meal" },
  meal_medium_meat: { ef: 1.8, label: "Meal with meat" },
  meal_vegetarian: { ef: 0.9, label: "Vegetarian meal" },
  meal_vegan: { ef: 0.5, label: "Vegan meal" },
};

export const PURCHASE_EF: Record<string, { ef: number; unit: string; label: string }> = {
  clothing:    { ef: 0.45, unit: "USD", label: "Clothing" },
  electronics: { ef: 0.75, unit: "USD", label: "Electronics" },
  services:    { ef: 0.08, unit: "USD", label: "Services" },
  smartphone:  { ef: 70,   unit: "item", label: "Smartphone" },
  laptop:      { ef: 200,  unit: "item", label: "Laptop" },
};

export function computeEmissions(
  category: string,
  subType: string,
  value: number,
  gridFactor = 0.475,
): { ef: number; emissions: number; unit: string } {
  if (category === "transport") {
    const t = TRANSPORT_EF[subType];
    if (!t) throw new Error("Unknown transport: " + subType);
    return { ef: t.ef, emissions: value * t.ef, unit: t.unit };
  }
  if (category === "electricity") {
    return { ef: gridFactor, emissions: value * gridFactor, unit: "kWh" };
  }
  if (category === "food") {
    const f = FOOD_MEAL_EF[subType];
    if (!f) throw new Error("Unknown food: " + subType);
    return { ef: f.ef, emissions: value * f.ef, unit: "meal" };
  }
  if (category === "purchase") {
    const p = PURCHASE_EF[subType];
    if (!p) throw new Error("Unknown purchase: " + subType);
    return { ef: p.ef, emissions: value * p.ef, unit: p.unit };
  }
  throw new Error("Unknown category: " + category);
}

export function equivalent(kg: number): string {
  if (kg < 1) return `${(kg * 1000).toFixed(0)}g — like a 1 km drive`;
  if (kg < 5) return `≈ driving ${(kg / 0.17).toFixed(0)} km`;
  if (kg < 20) return `≈ charging ${(kg / 0.01).toFixed(0)} smartphones`;
  if (kg < 100) return `≈ ${(kg / 27).toFixed(1)} kg of beef`;
  return `≈ ${(kg / 21).toFixed(1)} trees needed/year to offset`;
}

export const GLOBAL_DAILY_AVG = 22; // kg CO2e
