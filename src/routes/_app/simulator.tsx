import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { simulateScenarios, type ScenarioId } from "@/lib/simulator.functions";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { FlaskConical, Leaf, Car, Zap, UtensilsCrossed, Plane, Bike, Bus, Trees, Home as HomeIcon, Sparkles } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, ResponsiveContainer, Tooltip } from "recharts";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_app/simulator")({
  component: SimulatorPage,
});

const SCENARIOS: { id: ScenarioId; label: string; icon: typeof Leaf; color: string }[] = [
  { id: "go_vegetarian",      label: "Go vegetarian",        icon: UtensilsCrossed, color: "bg-accent-soft text-primary" },
  { id: "go_vegan",           label: "Go vegan",             icon: Leaf,            color: "bg-accent-soft text-primary" },
  { id: "ev_switch",          label: "Switch to EV",         icon: Car,             color: "bg-primary/10 text-primary" },
  { id: "bike_commute",       label: "Bike to work",         icon: Bike,            color: "bg-primary/10 text-primary" },
  { id: "transit_commute",    label: "Public transit",       icon: Bus,             color: "bg-primary/10 text-primary" },
  { id: "cut_flights",        label: "One less flight",      icon: Plane,           color: "bg-warning/15 text-warning" },
  { id: "cut_electricity_20", label: "Cut electricity 20%",  icon: Zap,             color: "bg-warning/15 text-warning" },
];

type Result = Awaited<ReturnType<ReturnType<typeof useServerFn<typeof simulateScenarios>>>>;

function SimulatorPage() {
  const sim = useServerFn(simulateScenarios);
  const [selected, setSelected] = useState<Set<ScenarioId>>(new Set());
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  function toggle(id: ScenarioId) {
    const next = new Set(selected);
    next.has(id) ? next.delete(id) : next.add(id);
    setSelected(next);
    setResult(null);
  }

  async function run() {
    if (selected.size === 0) return;
    setLoading(true);
    setResult(null);
    try {
      const r = await sim({ data: { scenarios: Array.from(selected) } });
      setResult(r);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md lg:max-w-6xl mx-auto px-5 lg:px-10 pt-8 lg:pt-10 pb-4">
      <div className="flex items-center gap-2 mb-2">
        <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center">
          <FlaskConical className="h-4 w-4 text-primary" />
        </div>
        <h1 className="text-2xl font-bold">What-if</h1>
      </div>
      <p className="text-sm text-muted-foreground mb-5">Pick one or more changes. We'll combine the savings based on your last 30 days.</p>

      <div className="grid grid-cols-2 gap-2.5">
        {SCENARIOS.map((s) => {
          const Icon = s.icon;
          const isActive = selected.has(s.id);
          return (
            <button
              key={s.id}
              onClick={() => toggle(s.id)}
              className={`relative flex flex-col items-start gap-2 p-4 rounded-2xl border-2 text-left transition-all ${isActive ? "border-primary bg-primary/5" : "border-border hover:border-primary/30"}`}
              aria-pressed={isActive}
            >
              <div className={`h-8 w-8 rounded-lg flex items-center justify-center ${s.color}`}>
                <Icon className="h-4 w-4" />
              </div>
              <span className="text-sm font-medium leading-tight">{s.label}</span>
              {isActive && (
                <span className="absolute top-2 right-2 h-5 w-5 rounded-full bg-primary text-primary-foreground text-[11px] flex items-center justify-center font-bold">✓</span>
              )}
            </button>
          );
        })}
      </div>

      <Button
        onClick={run}
        disabled={selected.size === 0 || loading}
        className="w-full h-12 rounded-xl mt-5 bg-primary hover:bg-primary-light text-primary-foreground"
      >
        {loading ? (
          <><Sparkles className="h-4 w-4 mr-2 animate-pulse" /> Running…</>
        ) : (
          <>Simulate {selected.size > 0 && `(${selected.size})`}</>
        )}
      </Button>

      <AnimatePresence mode="wait">
        {result && !loading && (
          <motion.div
            key="result"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mt-6 space-y-4"
          >
            {!result.hasData && (
              <div className="leaf-card-tinted text-xs text-muted-foreground">
                Showing projections from intelligent defaults. Log activities to make this more accurate.
              </div>
            )}

            {/* Hero */}
            <div className="leaf-card">
              <div className="text-xs uppercase tracking-wider text-primary font-semibold">Annual savings</div>
              <div className="num-display text-5xl text-accent mt-2">−{result.annualSavings.toFixed(0)}</div>
              <div className="text-sm text-muted-foreground">kg CO₂e / year</div>
              <div className="grid grid-cols-2 gap-3 mt-4 pt-4 border-t border-border/60">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Now (monthly)</div>
                  <div className="num-display text-lg">{result.currentMonthly.toFixed(0)} kg</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-primary">After (monthly)</div>
                  <div className="num-display text-lg text-primary">{result.projectedMonthly.toFixed(0)} kg</div>
                </div>
              </div>
            </div>

            {/* Score */}
            <div className="leaf-card-tinted">
              <div className="flex items-baseline justify-between mb-2">
                <span className="text-xs uppercase tracking-wider font-semibold text-primary">Carbon score</span>
                <span className="text-xs text-muted-foreground">+{Math.max(0, result.scoreAfter - result.scoreBefore)} pts</span>
              </div>
              <div className="flex items-baseline gap-3">
                <span className="num-display text-3xl text-muted-foreground line-through">{result.scoreBefore}</span>
                <span className="text-muted-foreground">→</span>
                <span className="num-display text-4xl text-primary">{result.scoreAfter}</span>
                <span className="text-xs text-muted-foreground">/ 100</span>
              </div>
            </div>

            {/* Forecast */}
            <div className="leaf-card">
              <div className="text-xs uppercase tracking-wider text-primary font-semibold mb-3">Emission forecast</div>
              <div className="h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={result.forecast}>
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
                    <YAxis hide />
                    <Tooltip contentStyle={{ fontSize: 12, borderRadius: 12 }} formatter={(v: number) => [`${v.toFixed(0)} kg`, "Monthly"]} />
                    <Line type="monotone" dataKey="kg" stroke="oklch(0.55 0.13 155)" strokeWidth={3} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Breakdown */}
            {result.breakdown.length > 0 && (
              <div className="leaf-card">
                <div className="text-xs uppercase tracking-wider text-primary font-semibold mb-3">Savings by action</div>
                <div className="space-y-3">
                  {result.breakdown.map((b) => {
                    const pct = (b.kg / Math.max(1, result.monthlySavings)) * 100;
                    return (
                      <div key={b.id}>
                        <div className="flex items-center justify-between text-sm mb-1">
                          <span>{b.label}</span>
                          <span className="num-display text-xs text-muted-foreground">−{b.kg.toFixed(1)} kg/mo</span>
                        </div>
                        <div className="h-1.5 bg-border rounded-full overflow-hidden">
                          <motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.7 }} className="h-full bg-accent rounded-full" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Equivalents */}
            <div className="grid grid-cols-3 gap-2">
              <Equiv icon={Trees} value={result.equivalents.trees} unit="trees" />
              <Equiv icon={Car} value={result.equivalents.cars} unit="cars off" />
              <Equiv icon={HomeIcon} value={result.equivalents.homes} unit="homes" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Equiv({ icon: Icon, value, unit }: { icon: typeof Trees; value: number; unit: string }) {
  return (
    <div className="leaf-card-tinted py-3 text-center">
      <Icon className="h-4 w-4 mx-auto text-primary mb-1" />
      <div className="num-display text-lg">{value < 1 ? value.toFixed(1) : Math.round(value)}</div>
      <div className="text-[10px] text-muted-foreground">{unit}/yr</div>
    </div>
  );
}
