import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Cell } from "recharts";
import { Bell, ArrowDown, ArrowUp, Sparkles } from "lucide-react";
import { GLOBAL_DAILY_AVG, equivalent } from "@/lib/emissions";
import { useServerFn } from "@tanstack/react-start";
import { generateInsight } from "@/lib/insights.functions";
import { generateEcoTwin } from "@/lib/ecotwin.functions";
import { listNotifications } from "@/lib/notifications.functions";
import { LogBar } from "@/components/LogBar";
import { LogSheet } from "@/components/LogSheet";
import { DashboardSkeleton } from "@/components/Skeletons";

export const Route = createFileRoute("/_app/dashboard")({
  component: Dashboard,
});

type Activity = {
  id: string;
  category: string;
  sub_type: string;
  calculated_emissions: number;
  activity_date: string;
  raw_input: string | null;
};

function Dashboard() {
  const { userId } = Route.useRouteContext();
  const [logOpen, setLogOpen] = useState(false);

  const { data: profile } = useQuery({
    queryKey: ["profile", userId],
    queryFn: async () => {
      const { data } = await supabase.from("user_profiles").select("display_name").eq("user_id", userId).maybeSingle();
      return data;
    },
  });

  const { data: activities, isLoading } = useQuery({
    queryKey: ["activities7", userId],
    queryFn: async (): Promise<Activity[]> => {
      const since = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10);
      const { data, error } = await supabase
        .from("activities")
        .select("id, category, sub_type, calculated_emissions, activity_date, raw_input")
        .eq("user_id", userId)
        .gte("activity_date", since)
        .order("activity_date", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Activity[];
    },
  });

  const listFn = useServerFn(listNotifications);
  const { data: notifs } = useQuery({
    queryKey: ["notifications-bell"],
    queryFn: () => listFn(),
    refetchInterval: 60_000,
  });
  const unread = notifs?.unread ?? 0;

  if (isLoading) return <DashboardSkeleton />;

  const today = new Date().toISOString().slice(0, 10);
  const todayKg = (activities ?? []).filter((a) => a.activity_date === today).reduce((s, a) => s + Number(a.calculated_emissions), 0);
  const delta = todayKg - GLOBAL_DAILY_AVG;

  const days = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date(Date.now() - (6 - i) * 86400_000).toISOString().slice(0, 10);
    const v = (activities ?? []).filter((a) => a.activity_date === d).reduce((s, a) => s + Number(a.calculated_emissions), 0);
    return { day: new Date(d).toLocaleDateString("en", { weekday: "short" }), kg: Number(v.toFixed(1)) };
  });

  const byCat = ["transport", "electricity", "food", "purchase"].map((c) => ({
    cat: c,
    kg: (activities ?? []).filter((a) => a.category === c).reduce((s, a) => s + Number(a.calculated_emissions), 0),
  }));
  const totalWeek = byCat.reduce((s, c) => s + c.kg, 0) || 1;

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 18) return "Good afternoon";
    return "Good evening";
  })();

  return (
    <div className="max-w-md lg:max-w-6xl mx-auto px-5 lg:px-10 pt-8 lg:pt-10 pb-4">
      <div className="flex items-center justify-between mb-5">
        <div>
          <div className="text-sm text-muted-foreground">{new Date().toLocaleDateString("en", { weekday: "long", month: "short", day: "numeric" })}</div>
          <h1 className="text-2xl lg:text-3xl font-bold mt-1">{greeting}, {profile?.display_name?.split(" ")[0] ?? "friend"} 🌿</h1>
        </div>
        <Link to="/notifications" className="relative h-10 w-10 rounded-full bg-surface border border-border flex items-center justify-center hover:border-primary/40 transition-colors lg:hidden" aria-label="Notifications">
          <Bell className="h-4 w-4 text-muted-foreground" />
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-warning text-[10px] font-bold text-white flex items-center justify-center">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Link>
      </div>

      {/* Log bar — primary entry (mobile only; desktop has sidebar button) */}
      <div className="lg:hidden">
        <LogBar onOpen={() => setLogOpen(true)} />
      </div>
      <LogSheet open={logOpen} onOpenChange={setLogOpen} />

      <div className="lg:grid lg:grid-cols-3 lg:gap-6 lg:mt-2">
        <div className="lg:col-span-2 lg:space-y-6">
      {/* Today hero */}
      <motion.div initial={{ scale: 0.97, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.4 }} className="leaf-card mt-4 lg:mt-0">
        <div className="text-xs text-muted-foreground uppercase tracking-wider">Today's footprint</div>
        <div className="flex items-baseline gap-2 mt-2">
          <CountUp value={todayKg} className="num-display text-5xl lg:text-6xl text-foreground" />
          <span className="text-sm text-muted-foreground">kg CO₂e</span>
        </div>
        <div className="flex items-center gap-1.5 mt-2 text-sm">
          {delta <= 0 ? (
            <><ArrowDown className="h-3.5 w-3.5 text-accent" /><span className="text-accent font-medium">{Math.abs(delta).toFixed(1)} kg below</span></>
          ) : (
            <><ArrowUp className="h-3.5 w-3.5 text-warning" /><span className="text-warning font-medium">{delta.toFixed(1)} kg above</span></>
          )}
          <span className="text-muted-foreground">global avg ({GLOBAL_DAILY_AVG} kg)</span>
        </div>
        {todayKg > 0 && <div className="text-xs text-muted-foreground mt-3">{equivalent(todayKg)}</div>}
      </motion.div>

      {/* Weekly chart */}
      <div className="mt-6 lg:mt-0 leaf-card-tinted">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display font-semibold">This week</h2>
          <span className="text-xs text-muted-foreground num-display">{totalWeek.toFixed(1)} kg total</span>
        </div>
        <div className="h-40 lg:h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={days}>
              <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
              <YAxis hide />
              <Bar dataKey="kg" radius={[8, 8, 0, 0]}>
                {days.map((d, i) => (
                  <Cell key={i} fill={d.kg > GLOBAL_DAILY_AVG ? "oklch(0.78 0.16 75)" : "oklch(0.68 0.18 145)"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Where it goes */}
      <div className="mt-6 lg:mt-0">
        <h2 className="font-display font-semibold mb-3">Where it goes</h2>
        {totalWeek <= 1 ? (
          <div className="leaf-card text-center py-6">
            <p className="text-sm text-muted-foreground">Your journey starts today.</p>
            <p className="text-xs text-muted-foreground mt-1">Tap the bar above to log your first activity.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {byCat.map((c) => (
              <div key={c.cat} className="leaf-card-tinted py-3">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-sm font-medium capitalize">{c.cat}</span>
                  <span className="text-xs num-display text-muted-foreground">{c.kg.toFixed(1)} kg · {((c.kg / totalWeek) * 100).toFixed(0)}%</span>
                </div>
                <div className="h-1.5 bg-border rounded-full overflow-hidden">
                  <motion.div initial={{ width: 0 }} animate={{ width: `${(c.kg / totalWeek) * 100}%` }} transition={{ duration: 0.6 }} className="h-full bg-accent rounded-full" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
        </div>

        <div className="lg:col-span-1 lg:space-y-4">
      <InsightCard hasData={(activities ?? []).length > 0} />
      <EcoTwinCard hasData={(activities ?? []).length > 0} />

      <Link
        to="/simulator"
        className="mt-4 lg:mt-0 leaf-card-tinted flex items-center justify-between hover:border-primary/40 transition-colors"
      >
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-primary">What-if simulator</div>
          <div className="text-sm text-muted-foreground mt-0.5">See the impact of one change.</div>
        </div>
        <span className="text-primary">→</span>
      </Link>
        </div>
      </div>
    </div>
  );
}

function CountUp({ value, className }: { value: number; className?: string }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const dur = 750;
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setV(value * eased);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className={className}>{v.toFixed(1)}</span>;
}

function InsightCard({ hasData }: { hasData: boolean }) {
  const gen = useServerFn(generateInsight);
  const [text, setText] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function run() {
    setLoading(true);
    try {
      const r = await gen();
      setText(r.insight);
    } catch {
      setText("Couldn't load insight right now.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="leaf-card mt-6">
      <div className="flex items-start gap-3">
        <div className="h-8 w-8 rounded-lg bg-accent-soft flex items-center justify-center shrink-0">
          <Sparkles className="h-4 w-4 text-primary" />
        </div>
        <div className="flex-1">
          <div className="text-xs font-semibold uppercase tracking-wider text-primary mb-1">AI Insight</div>
          {text ? (
            <p className="text-sm leading-relaxed">{text}</p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">{hasData ? "Get a personalized insight from your last 7 days." : "Log a few activities to unlock insights."}</p>
              {hasData && (
                <button onClick={run} disabled={loading} className="mt-2 text-sm font-medium text-primary hover:underline">
                  {loading ? "Thinking..." : "Generate insight →"}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function EcoTwinCard({ hasData }: { hasData: boolean }) {
  const gen = useServerFn(generateEcoTwin);
  const [data, setData] = useState<{ you_kg: number; twin_kg: number; delta: number; message: string } | null>(null);
  const [loading, setLoading] = useState(false);

  async function run() {
    setLoading(true);
    try {
      setData(await gen());
    } catch {
      setData({ you_kg: 0, twin_kg: 0, delta: 0, message: "Couldn't load your EcoTwin right now." });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="leaf-card mt-4 bg-gradient-to-br from-accent-soft/40 to-transparent border-accent-soft">
      <div className="flex items-start gap-3">
        <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
          <span className="text-base">🌱</span>
        </div>
        <div className="flex-1">
          <div className="text-xs font-semibold uppercase tracking-wider text-primary mb-1">Meet your EcoTwin</div>
          {data ? (
            <>
              <p className="text-sm leading-relaxed italic">"{data.message}"</p>
              {data.delta > 0 && (
                <div className="flex items-baseline gap-4 mt-3 pt-3 border-t border-border/60">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">You</div>
                    <div className="num-display text-lg">{data.you_kg.toFixed(0)} kg</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-primary">Twin</div>
                    <div className="num-display text-lg text-primary">{data.twin_kg.toFixed(0)} kg</div>
                  </div>
                  <div className="ml-auto">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Gap</div>
                    <div className="num-display text-lg text-accent">−{data.delta.toFixed(0)}</div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">{hasData ? "See the version of you living lighter." : "Log activities first to unlock your twin."}</p>
              {hasData && (
                <button onClick={run} disabled={loading} className="mt-2 text-sm font-medium text-primary hover:underline">
                  {loading ? "Meeting your twin..." : "Reveal twin →"}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
