import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getActiveGoal, setGoal } from "@/lib/goals.functions";
import { useState } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Target, Trophy, Flame } from "lucide-react";

export const Route = createFileRoute("/_app/goals")({
  component: GoalsPage,
});

const CATS = [
  { id: null, label: "Overall" },
  { id: "transport" as const, label: "Transport" },
  { id: "electricity" as const, label: "Electricity" },
  { id: "food" as const, label: "Food" },
  { id: "purchase" as const, label: "Purchase" },
];

function GoalsPage() {
  const fetchGoal = useServerFn(getActiveGoal);
  const save = useServerFn(setGoal);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["goal"],
    queryFn: () => fetchGoal(),
  });

  const [editing, setEditing] = useState(false);
  const [target, setTarget] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    const v = Number(target);
    if (!v || v <= 0) { toast.error("Enter a target in kg"); return; }
    setSaving(true);
    try {
      await save({ data: { target_kg: v, category: (cat ?? undefined) as never } });
      toast.success("Goal set 🎯");
      setEditing(false);
      qc.invalidateQueries({ queryKey: ["goal"] });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const goal = data?.goal;
  const progress = data?.progress;
  const pct = progress ? Math.min(100, (progress.used / progress.target) * 100) : 0;
  const onTrack = progress ? progress.used <= progress.target : true;

  return (
    <div className="max-w-md lg:max-w-6xl mx-auto px-5 lg:px-10 pt-8 lg:pt-10 pb-4">
      <div className="flex items-center gap-2 mb-6">
        <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center">
          <Target className="h-4 w-4 text-primary" />
        </div>
        <h1 className="text-2xl font-bold">Goals</h1>
      </div>

      {isLoading ? (
        <div className="leaf-card h-40 animate-pulse bg-muted/40" />
      ) : !goal || editing ? (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="leaf-card">
          <h2 className="font-display font-semibold text-lg">{editing ? "Update goal" : "Set your first goal"}</h2>
          <p className="text-sm text-muted-foreground mt-1">A monthly cap holds you accountable.</p>

          <Label className="mt-5 block">Monthly target (kg CO₂e)</Label>
          <Input
            type="number"
            inputMode="decimal"
            placeholder="e.g. 400"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="mt-1.5 h-12 rounded-xl num-display text-lg"
          />

          <Label className="mt-4 block">Focus area</Label>
          <div className="grid grid-cols-3 gap-1.5 mt-1.5">
            {CATS.map((c) => (
              <button
                key={c.label}
                onClick={() => setCat(c.id)}
                className={`h-10 px-2 rounded-xl text-xs font-medium border-2 transition-colors ${cat === c.id ? "border-primary bg-primary/5 text-primary" : "border-border text-muted-foreground"}`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="flex gap-2 mt-5">
            <Button onClick={submit} disabled={saving} className="flex-1 h-12 rounded-xl bg-primary hover:bg-primary-light text-primary-foreground">
              {saving ? "Saving..." : "Save goal"}
            </Button>
            {goal && (
              <Button variant="outline" onClick={() => setEditing(false)} className="rounded-xl">Cancel</Button>
            )}
          </div>
        </motion.div>
      ) : (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="leaf-card">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs uppercase tracking-wider text-muted-foreground">This month · {goal.category ?? "overall"}</div>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="num-display text-4xl">{progress?.used.toFixed(1)}</span>
                <span className="text-sm text-muted-foreground">/ {Number(goal.target_kg).toFixed(0)} kg</span>
              </div>
            </div>
            <div className={`h-12 w-12 rounded-2xl flex items-center justify-center ${onTrack ? "bg-accent-soft text-primary" : "bg-warning/15 text-warning"}`}>
              {onTrack ? <Trophy className="h-5 w-5" /> : <Flame className="h-5 w-5" />}
            </div>
          </div>

          <div className="mt-4 h-2.5 bg-border rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.8 }}
              className={`h-full rounded-full ${onTrack ? "bg-accent" : "bg-warning"}`}
            />
          </div>
          <div className="flex justify-between text-xs text-muted-foreground mt-2">
            <span>{pct.toFixed(0)}% used</span>
            <span>{Math.max(0, Number(goal.target_kg) - (progress?.used ?? 0)).toFixed(1)} kg left</span>
          </div>

          <Button onClick={() => { setEditing(true); setTarget(String(goal.target_kg)); setCat(goal.category); }} variant="outline" className="w-full mt-5 rounded-xl">
            Update goal
          </Button>
        </motion.div>
      )}

      <div className="mt-6 leaf-card-tinted">
        <h3 className="font-display font-semibold">Why set a goal?</h3>
        <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
          A clear monthly target turns vague good intentions into a measurable
          commitment. Pick something that feels stretching but possible — you
          can always raise it next month.
        </p>
      </div>
    </div>
  );
}
