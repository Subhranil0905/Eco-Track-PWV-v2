import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { simulateScenario } from "@/lib/simulator.functions";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { FlaskConical, Leaf, Car, Zap, UtensilsCrossed, Plane, Bike, Bus } from "lucide-react";

export const Route = createFileRoute("/_app/simulator")({
  component: SimulatorPage,
});

const SCENARIOS = [
  { id: "go_vegetarian",      label: "Go vegetarian",        icon: UtensilsCrossed, color: "bg-accent-soft text-primary" },
  { id: "go_vegan",           label: "Go vegan",             icon: Leaf,            color: "bg-accent-soft text-primary" },
  { id: "ev_switch",          label: "Switch to EV",         icon: Car,             color: "bg-primary/10 text-primary" },
  { id: "bike_commute",       label: "Bike to work 3x/wk",   icon: Bike,            color: "bg-primary/10 text-primary" },
  { id: "transit_commute",    label: "Transit commute",      icon: Bus,             color: "bg-primary/10 text-primary" },
  { id: "cut_flights",        label: "One less flight/year", icon: Plane,           color: "bg-warning/15 text-warning" },
  { id: "cut_electricity_20", label: "Cut electricity 20%",  icon: Zap,             color: "bg-warning/15 text-warning" },
] as const;

type Result = Awaited<ReturnType<ReturnType<typeof useServerFn<typeof simulateScenario>>>>;

function SimulatorPage() {
  const sim = useServerFn(simulateScenario);
  const [active, setActive] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  async function run(id: typeof SCENARIOS[number]["id"]) {
    setActive(id);
    setLoading(true);
    setResult(null);
    try {
      const r = await sim({ data: { scenario: id } });
      setResult(r);
    } catch (e) {
      setResult({
        label: "Error",
        category: "",
        reduction_30d: 0,
        annual: 0,
        currentTotal: 0,
        narrative: (e as Error).message,
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto px-5 pt-8 pb-4">
      <div className="flex items-center gap-2 mb-2">
        <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center">
          <FlaskConical className="h-4 w-4 text-primary" />
        </div>
        <h1 className="text-2xl font-bold">What-if</h1>
      </div>
      <p className="text-sm text-muted-foreground mb-6">Simulate a change based on your last 30 days.</p>

      <div className="grid grid-cols-2 gap-2.5">
        {SCENARIOS.map((s) => {
          const Icon = s.icon;
          const isActive = active === s.id;
          return (
            <button
              key={s.id}
              onClick={() => run(s.id)}
              className={`flex flex-col items-start gap-2 p-4 rounded-2xl border-2 text-left transition-all ${isActive ? "border-primary bg-primary/5" : "border-border hover:border-primary/30"}`}
            >
              <div className={`h-8 w-8 rounded-lg flex items-center justify-center ${s.color}`}>
                <Icon className="h-4 w-4" />
              </div>
              <span className="text-sm font-medium leading-tight">{s.label}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        {loading && (
          <motion.div
            key="loading"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="leaf-card mt-6"
          >
            <div className="flex items-center gap-3">
              <FlaskConical className="h-4 w-4 text-primary animate-pulse" />
              <span className="text-sm text-muted-foreground">Running simulation...</span>
            </div>
          </motion.div>
        )}
        {result && !loading && (
          <motion.div
            key={result.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="leaf-card mt-6"
          >
            <div className="text-xs uppercase tracking-wider text-primary font-semibold">{result.label}</div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="num-display text-4xl text-accent">−{result.annual.toFixed(0)}</span>
              <span className="text-sm text-muted-foreground">kg CO₂e / year</span>
            </div>
            <div className="text-xs text-muted-foreground mt-1 num-display">
              ({result.reduction_30d.toFixed(1)} kg over the next 30 days)
            </div>
            <p className="text-sm leading-relaxed mt-4">{result.narrative}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
