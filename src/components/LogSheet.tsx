import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { parseActivity } from "@/lib/ai-parse.functions";
import { logActivity } from "@/lib/activities.functions";
import { toast } from "sonner";
import { Sparkles, Send, Check, Edit3, Car, Zap, UtensilsCrossed, ShoppingBag, X } from "lucide-react";
import { TRANSPORT_EF, FOOD_MEAL_EF, PURCHASE_EF, equivalent } from "@/lib/emissions";

type ParsedActivity = {
  category: "transport" | "electricity" | "food" | "purchase";
  sub_type: string;
  activity_value: number;
  unit: string;
  ef: number;
  emissions: number;
  summary: string;
};

export function LogSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby="log-activity-title">
      <button
        type="button"
        aria-label="Close log activity"
        className="absolute inset-0 bg-foreground/30 backdrop-blur-[1px]"
        onClick={() => onOpenChange(false)}
      />
      <div className="fixed inset-x-0 bottom-0 mx-auto max-w-md lg:max-w-xl rounded-t-[18px] lg:rounded-2xl lg:bottom-auto lg:top-1/2 lg:-translate-y-1/2 lg:left-1/2 lg:-translate-x-1/2 lg:inset-x-auto border border-border bg-background shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="mx-auto mt-3 h-1.5 w-16 rounded-full bg-muted" />
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <h2 id="log-activity-title" className="font-display text-lg font-semibold">Log activity</h2>
          <button type="button" onClick={() => onOpenChange(false)} className="h-9 w-9 rounded-full bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <Tabs defaultValue="ai" className="px-4 pb-6">
          <TabsList className="w-full">
            <TabsTrigger value="ai" className="flex-1"><Sparkles className="h-3.5 w-3.5 mr-1.5" /> AI Chat</TabsTrigger>
            <TabsTrigger value="manual" className="flex-1">Manual</TabsTrigger>
          </TabsList>
          <TabsContent value="ai" className="mt-4"><AiTab onDone={() => onOpenChange(false)} /></TabsContent>
          <TabsContent value="manual" className="mt-4"><ManualTab onDone={() => onOpenChange(false)} /></TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

const CHIPS = [
  "I drove 20 km",
  "Took the bus to work and ate chicken biryani",
  "Bought a $40 shirt",
  "150 kWh this month",
];

function AiTab({ onDone }: { onDone: () => void }) {
  const parse = useServerFn(parseActivity);
  const log = useServerFn(logActivity);
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<{ activities: ParsedActivity[]; raw_input: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function run(t?: string) {
    const input = (t ?? text).trim();
    if (!input) return;
    setLoading(true);
    try {
      const r = await parse({ data: { text: input } });
      if (!r.activities.length) {
        toast.error("Couldn't recognize an activity. Try: 'drove 12 km' or '2 vegetarian meals'.");
        return;
      }
      setPreview(r);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function removeAt(i: number) {
    if (!preview) return;
    const next = preview.activities.filter((_, idx) => idx !== i);
    if (next.length === 0) setPreview(null);
    else setPreview({ ...preview, activities: next });
  }

  async function confirm() {
    if (!preview) return;
    setSaving(true);
    try {
      let ok = 0;
      const errors: string[] = [];
      for (const a of preview.activities) {
        try {
          await log({ data: {
            category: a.category,
            sub_type: a.sub_type,
            activity_value: a.activity_value,
            raw_input: preview.raw_input,
            source: "ai",
          }});
          ok++;
        } catch (e) {
          errors.push((e as Error).message);
        }
      }
      if (ok > 0) {
        toast.success(`Logged ${ok} ${ok === 1 ? "activity" : "activities"} ✓`);
        await Promise.all([
          qc.invalidateQueries({ queryKey: ["activities7"] }),
          qc.invalidateQueries({ queryKey: ["activity-history"] }),
          qc.invalidateQueries({ queryKey: ["insights"] }),
          qc.invalidateQueries({ queryKey: ["stats"] }),
        ]);
        setPreview(null);
        setText("");
        onDone();
      }
      if (errors.length) {
        toast.error(errors[0].includes("Unauthorized") ? "Session expired — please sign in again." : errors[0]);
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (preview) {
    const total = preview.activities.reduce((s, a) => s + a.emissions, 0);
    return (
      <div className="space-y-3">
        <div className="text-xs uppercase tracking-wider text-primary font-semibold">
          ✓ Detected {preview.activities.length} {preview.activities.length === 1 ? "activity" : "activities"}
        </div>
        {preview.activities.map((a, i) => (
          <div key={i} className="leaf-card-tinted py-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1 min-w-0">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{a.category}</div>
                <p className="text-sm mt-0.5">{a.summary}</p>
                <div className="num-display text-lg mt-1">{a.emissions.toFixed(2)} <span className="text-xs text-muted-foreground">kg CO₂e</span></div>
              </div>
              {preview.activities.length > 1 && (
                <button onClick={() => removeAt(i)} className="text-muted-foreground hover:text-warning p-1" aria-label="Remove">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        ))}
        <div className="flex items-center justify-between px-1 pt-1">
          <span className="text-xs text-muted-foreground uppercase tracking-wider">Total</span>
          <span className="num-display text-xl">{total.toFixed(2)} <span className="text-xs text-muted-foreground">kg</span></span>
        </div>
        <div className="text-xs text-muted-foreground">{equivalent(total)}</div>
        <div className="flex gap-2 pt-2">
          <Button onClick={confirm} disabled={saving} className="flex-1 bg-primary hover:bg-primary-light text-primary-foreground rounded-xl">
            <Check className="h-4 w-4 mr-1.5" /> {saving ? "Saving..." : `Save all (${preview.activities.length})`}
          </Button>
          <Button onClick={() => setPreview(null)} variant="outline" className="rounded-xl">
            <Edit3 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="text-xs text-muted-foreground mb-2">Try one:</div>
      <div className="flex flex-wrap gap-1.5 mb-4">
        {CHIPS.map((c) => (
          <button key={c} onClick={() => { setText(c); run(c); }} className="text-xs px-3 py-1.5 rounded-full bg-secondary text-secondary-foreground hover:bg-accent-soft transition-colors">
            {c}
          </button>
        ))}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); run(); }} className="flex gap-2">
        <Input
          placeholder="Tell me what you did today..."
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="flex-1 h-12 rounded-xl"
          disabled={loading}
        />
        <Button type="submit" disabled={loading || !text.trim()} className="h-12 w-12 rounded-xl bg-primary hover:bg-primary-light text-primary-foreground p-0">
          {loading ? <Sparkles className="h-4 w-4 animate-pulse" /> : <Send className="h-4 w-4" />}
        </Button>
      </form>
      <p className="text-[11px] text-muted-foreground mt-2">Tip: chain multiple activities in one sentence.</p>
    </div>
  );
}

const CATS = [
  { id: "transport" as const, label: "Transport", icon: Car, sub: TRANSPORT_EF, unitLabel: "km" },
  { id: "electricity" as const, label: "Electricity", icon: Zap, sub: { kwh: { ef: 0.475, label: "Electricity" } }, unitLabel: "kWh" },
  { id: "food" as const, label: "Food", icon: UtensilsCrossed, sub: FOOD_MEAL_EF, unitLabel: "meals" },
  { id: "purchase" as const, label: "Purchase", icon: ShoppingBag, sub: PURCHASE_EF, unitLabel: "$ or item" },
];

function ManualTab({ onDone }: { onDone: () => void }) {
  const log = useServerFn(logActivity);
  const qc = useQueryClient();
  const [cat, setCat] = useState<typeof CATS[number]>(CATS[0]);
  const [sub, setSub] = useState<string>(Object.keys(CATS[0].sub)[0]);
  const [value, setValue] = useState("");
  const [loading, setLoading] = useState(false);

  function switchCat(c: typeof CATS[number]) {
    setCat(c);
    setSub(Object.keys(c.sub)[0]);
  }

  const subOptions = Object.entries(cat.sub);
  const ef = (cat.sub as Record<string, { ef: number }>)[sub]?.ef ?? 0;
  const preview = (Number(value) || 0) * ef;

  async function save() {
    const v = Number(value);
    if (!v || v <= 0) { toast.error("Enter a value"); return; }
    setLoading(true);
    try {
      await log({ data: {
        category: cat.id,
        sub_type: sub,
        activity_value: v,
        source: "manual",
      }});
      toast.success("Logged ✓");
      qc.invalidateQueries({ queryKey: ["activities7"] });
      qc.invalidateQueries({ queryKey: ["activity-history"] });
      qc.invalidateQueries({ queryKey: ["insights"] });
      qc.invalidateQueries({ queryKey: ["stats"] });
      setValue("");
      onDone();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="grid grid-cols-4 gap-2 mb-4">
        {CATS.map((c) => {
          const Icon = c.icon;
          const active = cat.id === c.id;
          return (
            <button key={c.id} onClick={() => switchCat(c)} className={`flex flex-col items-center gap-1 py-3 rounded-xl border-2 transition-colors ${active ? "border-primary bg-primary/5 text-primary" : "border-border text-muted-foreground"}`}>
              <Icon className="h-4 w-4" />
              <span className="text-[10px] font-medium">{c.label}</span>
            </button>
          );
        })}
      </div>

      <Label>Type</Label>
      <select value={sub} onChange={(e) => setSub(e.target.value)} className="w-full h-11 mt-1.5 rounded-xl border border-input bg-background px-3 text-sm">
        {subOptions.map(([k, v]) => (
          <option key={k} value={k}>{(v as { label: string }).label}</option>
        ))}
      </select>

      <Label className="mt-4 block">Amount ({cat.unitLabel})</Label>
      <Input type="number" inputMode="decimal" placeholder="0" value={value} onChange={(e) => setValue(e.target.value)} className="mt-1.5 h-12 rounded-xl text-lg num-display" />

      <div className="leaf-card-tinted mt-5 py-3 flex items-center justify-between">
        <span className="text-xs text-muted-foreground uppercase tracking-wider">Estimated</span>
        <span className="num-display text-xl">{preview.toFixed(2)} <span className="text-xs text-muted-foreground">kg</span></span>
      </div>

      <Button onClick={save} disabled={loading} className="w-full h-12 rounded-xl mt-5 bg-primary hover:bg-primary-light text-primary-foreground">
        {loading ? "Saving..." : "Log it"}
      </Button>
    </div>
  );
}
