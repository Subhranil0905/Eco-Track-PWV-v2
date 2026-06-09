import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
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
import { Sparkles, Send, Check, Edit3, Car, Zap, UtensilsCrossed, ShoppingBag } from "lucide-react";
import { TRANSPORT_EF, FOOD_MEAL_EF, PURCHASE_EF, equivalent } from "@/lib/emissions";

type Parsed = Awaited<ReturnType<ReturnType<typeof useServerFn<typeof parseActivity>>>>;

export function LogSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[90vh]">
        <DrawerHeader>
          <DrawerTitle className="font-display">Log activity</DrawerTitle>
        </DrawerHeader>
        <Tabs defaultValue="ai" className="px-4 pb-6">
          <TabsList className="w-full">
            <TabsTrigger value="ai" className="flex-1"><Sparkles className="h-3.5 w-3.5 mr-1.5" /> AI Chat</TabsTrigger>
            <TabsTrigger value="manual" className="flex-1">Manual</TabsTrigger>
          </TabsList>
          <TabsContent value="ai" className="mt-4"><AiTab onDone={() => onOpenChange(false)} /></TabsContent>
          <TabsContent value="manual" className="mt-4"><ManualTab onDone={() => onOpenChange(false)} /></TabsContent>
        </Tabs>
      </DrawerContent>
    </Drawer>
  );
}

const CHIPS = ["I drove 20 km", "2 vegetarian meals", "150 kWh this month", "Bought a $40 shirt"];

function AiTab({ onDone }: { onDone: () => void }) {
  const parse = useServerFn(parseActivity);
  const log = useServerFn(logActivity);
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<Parsed | null>(null);

  async function run(t?: string) {
    const input = (t ?? text).trim();
    if (!input) return;
    setLoading(true);
    try {
      const r = await parse({ data: { text: input } });
      setPreview(r);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function confirm() {
    if (!preview) return;
    try {
      await log({ data: {
        category: preview.category as "transport" | "electricity" | "food" | "purchase",
        sub_type: preview.sub_type,
        activity_value: preview.activity_value,
        raw_input: preview.raw_input,
        source: "ai",
      }});
      toast.success("Logged ✓");
      qc.invalidateQueries({ queryKey: ["activities7"] });
      qc.invalidateQueries({ queryKey: ["insights"] });
      qc.invalidateQueries({ queryKey: ["stats"] });
      setPreview(null);
      setText("");
      onDone();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (preview) {
    return (
      <div className="leaf-card">
        <div className="text-xs uppercase tracking-wider text-primary font-semibold mb-2">✓ Activity detected</div>
        <p className="text-sm">{preview.summary}</p>
        <div className="num-display text-3xl mt-3">{preview.emissions.toFixed(2)} <span className="text-sm text-muted-foreground">kg CO₂e</span></div>
        <div className="text-xs text-muted-foreground mt-1">{equivalent(preview.emissions)}</div>
        <div className="flex gap-2 mt-4">
          <Button onClick={confirm} className="flex-1 bg-primary hover:bg-primary-light text-primary-foreground rounded-xl">
            <Check className="h-4 w-4 mr-1.5" /> Save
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
          placeholder="Tell me what you did..."
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="flex-1 h-12 rounded-xl"
          disabled={loading}
        />
        <Button type="submit" disabled={loading || !text.trim()} className="h-12 w-12 rounded-xl bg-primary hover:bg-primary-light text-primary-foreground p-0">
          {loading ? <Sparkles className="h-4 w-4 animate-pulse" /> : <Send className="h-4 w-4" />}
        </Button>
      </form>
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
