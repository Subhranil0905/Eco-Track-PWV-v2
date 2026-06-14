import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useState } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PieChart, Pie, Cell, LineChart, Line, XAxis, YAxis, ResponsiveContainer, Tooltip } from "recharts";

export const Route = createFileRoute("/_app/insights")({
  component: Insights,
});

const CAT_COLORS: Record<string, string> = {
  transport: "oklch(0.38 0.08 155)",
  electricity: "oklch(0.68 0.18 145)",
  food: "oklch(0.88 0.08 150)",
  purchase: "oklch(0.78 0.16 75)",
};

function Insights() {
  const { userId } = Route.useRouteContext();
  const [range, setRange] = useState<"7" | "30" | "90">("30");

  const { data: rows } = useQuery({
    queryKey: ["insights", userId, range],
    queryFn: async () => {
      const since = new Date(Date.now() - Number(range) * 86400_000).toISOString().slice(0, 10);
      const { data, error } = await supabase
        .from("activities")
        .select("category, calculated_emissions, activity_date")
        .eq("user_id", userId)
        .gte("activity_date", since)
        .order("activity_date");
      if (error) throw error;
      return data ?? [];
    },
  });

  const total = (rows ?? []).reduce((s, r) => s + Number(r.calculated_emissions), 0);
  const byCat = ["transport", "electricity", "food", "purchase"].map((c) => ({
    name: c,
    value: (rows ?? []).filter((r) => r.category === c).reduce((s, r) => s + Number(r.calculated_emissions), 0),
  })).filter((c) => c.value > 0);

  const byDay = new Map<string, number>();
  for (const r of rows ?? []) {
    const k = r.activity_date as string;
    byDay.set(k, (byDay.get(k) ?? 0) + Number(r.calculated_emissions));
  }
  const trend = Array.from(byDay.entries()).map(([d, v]) => ({ d: d.slice(5), kg: Number(v.toFixed(1)) }));

  return (
    <div className="max-w-md lg:max-w-6xl mx-auto px-5 lg:px-10 pt-8 lg:pt-10 pb-4">
      <h1 className="text-2xl font-bold">Insights</h1>
      <p className="text-sm text-muted-foreground mt-1">Your footprint, broken down.</p>

      <Tabs value={range} onValueChange={(v) => setRange(v as "7" | "30" | "90")} className="mt-5">
        <TabsList className="w-full">
          <TabsTrigger value="7" className="flex-1">Week</TabsTrigger>
          <TabsTrigger value="30" className="flex-1">Month</TabsTrigger>
          <TabsTrigger value="90" className="flex-1">90 days</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="leaf-card mt-5">
        <div className="text-xs text-muted-foreground uppercase tracking-wider">Total — last {range} days</div>
        <div className="num-display text-4xl mt-1">{total.toFixed(1)}<span className="text-base text-muted-foreground ml-2">kg CO₂e</span></div>
      </div>

      {byCat.length === 0 ? (
        <div className="leaf-card mt-5 text-center py-8">
          <p className="text-sm text-muted-foreground">Log 3 days of activities to unlock your first insights.</p>
        </div>
      ) : (
        <>
          <div className="leaf-card-tinted mt-5">
            <h2 className="font-display font-semibold mb-2">Breakdown</h2>
            <div className="h-52 flex items-center">
              <ResponsiveContainer width="60%" height="100%">
                <PieChart>
                  <Pie data={byCat} dataKey="value" innerRadius={45} outerRadius={75} paddingAngle={2}>
                    {byCat.map((e) => <Cell key={e.name} fill={CAT_COLORS[e.name]} />)}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="flex-1 space-y-2">
                {byCat.map((c) => (
                  <div key={c.name} className="flex items-center gap-2 text-sm">
                    <div className="h-2.5 w-2.5 rounded-full" style={{ background: CAT_COLORS[c.name] }} />
                    <span className="capitalize flex-1">{c.name}</span>
                    <span className="num-display text-xs text-muted-foreground">{((c.value / total) * 100).toFixed(0)}%</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="leaf-card-tinted mt-5">
            <h2 className="font-display font-semibold mb-2">Trend</h2>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend}>
                  <XAxis dataKey="d" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} width={30} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid var(--border)", fontSize: 12 }} />
                  <Line type="monotone" dataKey="kg" stroke="var(--primary)" strokeWidth={2.5} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
