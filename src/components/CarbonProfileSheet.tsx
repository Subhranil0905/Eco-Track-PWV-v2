import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { GRID_EF } from "@/lib/emissions";
import { Check } from "lucide-react";

const COUNTRIES = [
  { id: "india", label: "India" },
  { id: "us_grid", label: "USA" },
  { id: "eu_grid", label: "EU" },
  { id: "global_avg", label: "Other" },
];
const TRANSPORTS = [
  { id: "gasoline_car", label: "Car (Petrol)" },
  { id: "diesel_car", label: "Car (Diesel)" },
  { id: "ev", label: "EV" },
  { id: "bike", label: "Bike" },
  { id: "public_bus", label: "Bus" },
  { id: "train", label: "Train" },
  { id: "walk", label: "Walk" },
  { id: "flight_short", label: "Flights" },
];
const DIETS = [
  { id: "high_meat", label: "High Meat" },
  { id: "medium_meat", label: "Medium Meat" },
  { id: "vegetarian", label: "Vegetarian" },
  { id: "vegan", label: "Vegan" },
];

function toggle<T>(list: T[], x: T) {
  return list.includes(x) ? list.filter((i) => i !== x) : [...list, x];
}

type Profile = {
  country?: string;
  transport_modes?: string[];
  diet_styles?: string[];
  household_size?: number;
  monthly_kwh?: number | null;
};

export function CarbonProfileSheet({
  open,
  onOpenChange,
  userId,
  profile,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  userId: string;
  profile: Profile | null | undefined;
}) {
  const qc = useQueryClient();
  const [country, setCountry] = useState("global_avg");
  const [transports, setTransports] = useState<string[]>([]);
  const [diets, setDiets] = useState<string[]>([]);
  const [household, setHousehold] = useState(1);
  const [kwh, setKwh] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !profile) return;
    setCountry(profile.country ?? "global_avg");
    setTransports(profile.transport_modes ?? []);
    setDiets(profile.diet_styles ?? []);
    setHousehold(profile.household_size ?? 1);
    setKwh(profile.monthly_kwh ? String(profile.monthly_kwh) : "");
  }, [open, profile]);

  async function save() {
    if (transports.length === 0) { toast.error("Pick at least one transport"); return; }
    if (diets.length === 0) { toast.error("Pick at least one diet"); return; }
    setSaving(true);
    try {
      const grid_factor = GRID_EF[country] ?? 0.475;
      const { error } = await supabase.from("user_profiles").update({
        country,
        transport: transports[0],
        diet: diets[0],
        transport_modes: transports,
        diet_styles: diets,
        household_size: household,
        monthly_kwh: kwh ? Number(kwh) : null,
        grid_factor,
      }).eq("user_id", userId);
      if (error) throw error;
      toast.success("Carbon profile updated. Future estimates recalculated.");
      qc.invalidateQueries({ queryKey: ["profile-full", userId] });
      qc.invalidateQueries({ queryKey: ["profile", userId] });
      onOpenChange(false);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[92vh]">
        <DrawerHeader>
          <DrawerTitle className="font-display">Edit Carbon Profile</DrawerTitle>
        </DrawerHeader>
        <div className="px-5 pb-6 overflow-y-auto">
          <Label className="text-xs uppercase tracking-wider text-muted-foreground">Country / Region</Label>
          <div className="grid grid-cols-4 gap-2 mt-2">
            {COUNTRIES.map((c) => (
              <button key={c.id} onClick={() => setCountry(c.id)} className={`h-10 rounded-lg text-xs font-medium border-2 transition-colors ${country === c.id ? "border-primary bg-primary/5 text-primary" : "border-border"}`}>
                {c.label}
              </button>
            ))}
          </div>

          <Label className="mt-5 block text-xs uppercase tracking-wider text-muted-foreground">Primary transport (pick any)</Label>
          <div className="grid grid-cols-2 gap-2 mt-2">
            {TRANSPORTS.map((t) => {
              const active = transports.includes(t.id);
              return (
                <button key={t.id} onClick={() => setTransports(toggle(transports, t.id))} className={`relative h-11 px-3 rounded-lg text-sm font-medium border-2 flex items-center transition-colors ${active ? "border-primary bg-primary/5 text-primary" : "border-border"}`}>
                  <span className="flex-1 text-left">{t.label}</span>
                  {active && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                </button>
              );
            })}
          </div>

          <Label className="mt-5 block text-xs uppercase tracking-wider text-muted-foreground">Diet (pick any)</Label>
          <div className="grid grid-cols-2 gap-2 mt-2">
            {DIETS.map((d) => {
              const active = diets.includes(d.id);
              return (
                <button key={d.id} onClick={() => setDiets(toggle(diets, d.id))} className={`relative h-11 px-3 rounded-lg text-sm font-medium border-2 flex items-center transition-colors ${active ? "border-primary bg-primary/5 text-primary" : "border-border"}`}>
                  <span className="flex-1 text-left">{d.label}</span>
                  {active && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                </button>
              );
            })}
          </div>

          <Label className="mt-5 block text-xs uppercase tracking-wider text-muted-foreground">Household size</Label>
          <div className="flex gap-2 mt-2">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <button key={n} onClick={() => setHousehold(n)} className={`h-10 w-10 rounded-lg border-2 font-mono text-sm font-semibold transition-colors ${household === n ? "border-primary bg-primary/5 text-primary" : "border-border"}`}>
                {n === 8 ? "8+" : n}
              </button>
            ))}
          </div>

          <Label className="mt-5 block text-xs uppercase tracking-wider text-muted-foreground" htmlFor="kwh-edit">Monthly electricity (kWh) — optional</Label>
          <Input id="kwh-edit" type="number" inputMode="decimal" value={kwh} onChange={(e) => setKwh(e.target.value)} className="mt-2 h-11 rounded-xl" placeholder="e.g. 250" />

          <Button onClick={save} disabled={saving} className="w-full h-12 rounded-xl mt-6 bg-primary hover:bg-primary-light text-primary-foreground">
            {saving ? "Saving..." : "Save changes"}
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
