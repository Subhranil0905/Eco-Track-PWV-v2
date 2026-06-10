import { createFileRoute, useNavigate, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { GRID_EF, DIET_DAILY } from "@/lib/emissions";
import { Leaf, Sparkles, Check } from "lucide-react";

export const Route = createFileRoute("/onboarding")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
  },
  component: Onboarding,
});

const COUNTRIES = [
  { id: "india", label: "India" },
  { id: "us_grid", label: "United States" },
  { id: "eu_grid", label: "Europe" },
  { id: "global_avg", label: "Other / Global" },
];
const TRANSPORTS = [
  { id: "gasoline_car", label: "Car", emoji: "🚗" },
  { id: "public_bus", label: "Bus / Transit", emoji: "🚌" },
  { id: "train", label: "Train", emoji: "🚆" },
  { id: "bike", label: "Bike", emoji: "🚴" },
  { id: "walk", label: "Walk", emoji: "🚶" },
  { id: "flight_short", label: "Flights", emoji: "✈️" },
];
const DIETS = [
  { id: "high_meat", label: "High meat" },
  { id: "medium_meat", label: "Some meat" },
  { id: "vegetarian", label: "Vegetarian" },
  { id: "vegan", label: "Vegan" },
];

function toggle<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

function Onboarding() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [country, setCountry] = useState("global_avg");
  const [transports, setTransports] = useState<string[]>(["gasoline_car"]);
  const [diets, setDiets] = useState<string[]>(["medium_meat"]);
  const [household, setHousehold] = useState(1);
  const [kwh, setKwh] = useState("");
  const [saving, setSaving] = useState(false);

  async function finish() {
    if (transports.length === 0) { toast.error("Pick at least one way you get around"); setStep(1); return; }
    if (diets.length === 0) { toast.error("Pick at least one diet style"); setStep(2); return; }
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Not signed in");
      const grid_factor = GRID_EF[country] ?? 0.475;
      const { error } = await supabase.from("user_profiles").update({
        country,
        // Keep singular cols for backward compat with simulator/profile reads
        transport: transports[0],
        diet: diets[0],
        transport_modes: transports,
        diet_styles: diets,
        household_size: household,
        monthly_kwh: kwh ? Number(kwh) : null,
        grid_factor,
        onboarded: true,
      }).eq("user_id", u.user.id);
      if (error) throw error;
      navigate({ to: "/dashboard" });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  // Baseline: average across selected diets + electricity share + transport mix
  const avgDiet =
    diets.length === 0 ? DIET_DAILY.medium_meat
      : diets.reduce((s, d) => s + (DIET_DAILY[d] ?? 0), 0) / diets.length;
  const monthlyShare = kwh ? (Number(kwh) * (GRID_EF[country] ?? 0.475)) / 30 / Math.max(household, 1) : 4.5;
  const transportEst =
    transports.length === 0 ? 0
      : transports.reduce((s, t) => {
          const map: Record<string, number> = { gasoline_car: 4, public_bus: 1.5, train: 0.8, bike: 0, walk: 0, flight_short: 2 };
          return s + (map[t] ?? 0);
        }, 0) / transports.length;
  const baseline = avgDiet + monthlyShare + transportEst;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <div className="px-6 pt-6 flex items-center gap-2">
        <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center">
          <Leaf className="h-4 w-4 text-primary-foreground" />
        </div>
        <span className="font-display font-bold">EcoTrack</span>
      </div>
      <div className="px-6 pt-4 flex gap-1.5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`h-1.5 flex-1 rounded-full transition-colors ${i <= step ? "bg-primary" : "bg-border"}`} />
        ))}
      </div>

      <div className="flex-1 px-6 py-8 max-w-md mx-auto w-full">
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.25 }}
          >
            {step === 0 && (
              <>
                <h1 className="text-3xl font-bold leading-tight">Your planet.<br />Your footprint.<br /><span className="text-primary">Your change.</span></h1>
                <p className="text-muted-foreground mt-4">Let's build your carbon profile. Takes 60 seconds.</p>
              </>
            )}
            {step === 1 && (
              <>
                <h2 className="text-2xl font-bold mb-1">Where do you live?</h2>
                <p className="text-muted-foreground mb-6 text-sm">This sets your electricity grid footprint.</p>
                <div className="space-y-2">
                  {COUNTRIES.map((c) => (
                    <Choice key={c.id} active={country === c.id} onClick={() => setCountry(c.id)}>{c.label}</Choice>
                  ))}
                </div>
                <div className="flex items-baseline justify-between mt-8 mb-3">
                  <h3 className="text-sm font-semibold">How do you mostly get around?</h3>
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Pick any</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {TRANSPORTS.map((t) => (
                    <MultiChoice key={t.id} active={transports.includes(t.id)} onClick={() => setTransports(toggle(transports, t.id))}>
                      <span className="mr-2">{t.emoji}</span>{t.label}
                    </MultiChoice>
                  ))}
                </div>
              </>
            )}
            {step === 2 && (
              <>
                <h2 className="text-2xl font-bold mb-1">Your daily habits</h2>
                <p className="text-muted-foreground mb-6 text-sm">Don't overthink it — you can edit anytime.</p>
                <div className="flex items-baseline justify-between mb-3">
                  <h3 className="text-sm font-semibold">Diet</h3>
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Pick any</span>
                </div>
                <div className="space-y-2">
                  {DIETS.map((d) => (
                    <MultiChoice key={d.id} active={diets.includes(d.id)} onClick={() => setDiets(toggle(diets, d.id))}>{d.label}</MultiChoice>
                  ))}
                </div>
                <h3 className="text-sm font-semibold mt-6 mb-3">Household size</h3>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <button
                      key={n}
                      onClick={() => setHousehold(n)}
                      className={`h-12 w-12 rounded-xl border-2 font-mono font-semibold transition-colors ${household === n ? "border-primary bg-primary/5 text-primary" : "border-border"}`}
                    >{n === 6 ? "6+" : n}</button>
                  ))}
                </div>
                <div className="mt-6">
                  <Label htmlFor="kwh">Monthly electricity (kWh) — optional</Label>
                  <Input id="kwh" type="number" inputMode="decimal" placeholder="e.g. 250" value={kwh} onChange={(e) => setKwh(e.target.value)} className="mt-1.5" />
                </div>
              </>
            )}
            {step === 3 && (
              <>
                <div className="text-center">
                  <Sparkles className="h-8 w-8 text-primary mx-auto mb-3" />
                  <h2 className="text-2xl font-bold">Here's your starting footprint.</h2>
                  <p className="text-muted-foreground mt-2 text-sm">Estimated from your profile.</p>
                </div>
                <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.2 }} className="leaf-card mt-8 text-center py-8">
                  <div className="text-xs text-muted-foreground uppercase tracking-wider mb-2">Today's estimate</div>
                  <div className="num-display text-5xl text-primary">{baseline.toFixed(1)}</div>
                  <div className="text-sm text-muted-foreground mt-1">kg CO₂e</div>
                  <div className="text-xs text-muted-foreground mt-4">vs. global avg 22 kg/day</div>
                </motion.div>
                <p className="text-center text-sm text-muted-foreground mt-6">
                  Now let's start logging and reducing it.
                </p>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="px-6 pb-8 pt-2 max-w-md mx-auto w-full">
        {step < 3 ? (
          <Button onClick={() => setStep(step + 1)} className="w-full h-12 bg-primary hover:bg-primary-light text-primary-foreground rounded-xl text-base">
            {step === 0 ? "Get started" : "Continue"}
          </Button>
        ) : (
          <Button onClick={finish} disabled={saving} className="w-full h-12 bg-primary hover:bg-primary-light text-primary-foreground rounded-xl text-base">
            {saving ? "Saving..." : "Let's reduce it →"}
          </Button>
        )}
      </div>
    </div>
  );
}

function Choice({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`w-full text-left px-4 h-12 rounded-xl border-2 font-medium transition-all ${active ? "border-primary bg-primary/5 text-primary" : "border-border hover:border-primary/40"}`}
    >{children}</button>
  );
}

function MultiChoice({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`relative w-full text-left px-4 h-12 rounded-xl border-2 font-medium transition-all flex items-center ${active ? "border-primary bg-primary/5 text-primary" : "border-border hover:border-primary/40"}`}
    >
      <span className="flex-1">{children}</span>
      <span className={`h-5 w-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-all ${active ? "border-primary bg-primary" : "border-border"}`}>
        {active && <Check className="h-3 w-3 text-primary-foreground" strokeWidth={3} />}
      </span>
    </button>
  );
}
