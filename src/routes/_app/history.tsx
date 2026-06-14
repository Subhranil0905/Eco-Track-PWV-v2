import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { deleteActivity } from "@/lib/activities.functions";
import { Trash2, ArrowLeft, Car, Zap, UtensilsCrossed, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { useState } from "react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/_app/history")({
  component: HistoryPage,
});

type Row = {
  id: string;
  category: string;
  sub_type: string;
  unit: string;
  activity_value: number;
  calculated_emissions: number;
  raw_input: string | null;
  source: string;
  activity_date: string;
  created_at: string;
};

const ICONS: Record<string, typeof Car> = {
  transport: Car, electricity: Zap, food: UtensilsCrossed, purchase: ShoppingBag,
};

function HistoryPage() {
  const { userId } = Route.useRouteContext();
  const qc = useQueryClient();
  const del = useServerFn(deleteActivity);
  const [pendingDelete, setPendingDelete] = useState<Row | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["activity-history", userId],
    queryFn: async (): Promise<Row[]> => {
      const { data, error } = await supabase
        .from("activities")
        .select("id, category, sub_type, unit, activity_value, calculated_emissions, raw_input, source, activity_date, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as Row[];
    },
  });

  async function doDelete() {
    if (!pendingDelete) return;
    try {
      await del({ data: { id: pendingDelete.id } });
      toast.success("Deleted");
      qc.invalidateQueries({ queryKey: ["activity-history"] });
      qc.invalidateQueries({ queryKey: ["activities7"] });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setPendingDelete(null);
    }
  }

  const groups: Record<string, Row[]> = {};
  for (const r of data ?? []) {
    (groups[r.activity_date] ||= []).push(r);
  }
  const dates = Object.keys(groups).sort((a, b) => (a < b ? 1 : -1));

  return (
    <div className="max-w-md lg:max-w-6xl mx-auto px-5 lg:px-10 pt-8 lg:pt-10 pb-4">
      <div className="flex items-center gap-3 mb-6">
        <Link to="/profile" className="h-9 w-9 rounded-xl bg-surface border border-border flex items-center justify-center" aria-label="Back">
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="text-2xl font-bold">Activity history</h1>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[...Array(6)].map((_, i) => <div key={i} className="leaf-card-tinted h-16 animate-pulse" />)}
        </div>
      ) : dates.length === 0 ? (
        <div className="leaf-card text-center py-10">
          <p className="text-sm text-muted-foreground">No activities yet.</p>
          <p className="text-xs text-muted-foreground mt-1">Log your first one from the home screen.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {dates.map((d) => {
            const rows = groups[d];
            const total = rows.reduce((s, r) => s + Number(r.calculated_emissions), 0);
            const label = new Date(d).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" });
            return (
              <section key={d}>
                <div className="flex items-baseline justify-between mb-2 px-1">
                  <h2 className="text-sm font-display font-semibold">{label}</h2>
                  <span className="text-xs text-muted-foreground num-display">{total.toFixed(1)} kg</span>
                </div>
                <div className="space-y-2">
                  {rows.map((r) => {
                    const Icon = ICONS[r.category] ?? Car;
                    return (
                      <div key={r.id} className="leaf-card-tinted py-3 flex items-center gap-3">
                        <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                          <Icon className="h-4 w-4 text-primary" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium truncate">
                            {r.raw_input ?? `${r.sub_type.replace(/_/g, " ")} · ${r.activity_value} ${r.unit}`}
                          </div>
                          <div className="text-[11px] text-muted-foreground capitalize">
                            {r.category} · {r.sub_type.replace(/_/g, " ")} · {r.source === "ai" ? "AI" : "manual"}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="num-display text-sm">{Number(r.calculated_emissions).toFixed(2)} kg</div>
                          <button onClick={() => setPendingDelete(r)} className="text-muted-foreground hover:text-warning mt-1" aria-label="Delete">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this activity?</AlertDialogTitle>
            <AlertDialogDescription>
              Your dashboard totals will update. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={doDelete} className="bg-warning text-white hover:bg-warning/90">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
