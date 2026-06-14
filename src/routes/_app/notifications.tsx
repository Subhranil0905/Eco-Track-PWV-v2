import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Bell, BellRing, Check, Trash2, BellOff, ChevronLeft } from "lucide-react";
import { toast } from "sonner";
import { listNotifications, markAllRead, deleteNotification, generateWeeklyRecap } from "@/lib/notifications.functions";
import { hasPushSubscription, sendTestPush } from "@/lib/push.functions";
import { enablePush, disablePush, pushSupported } from "@/lib/push-client";
import { ListSkeleton } from "@/components/Skeletons";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_app/notifications")({
  component: NotificationsPage,
});

function NotificationsPage() {
  const list = useServerFn(listNotifications);
  const markAll = useServerFn(markAllRead);
  const del = useServerFn(deleteNotification);
  const recap = useServerFn(generateWeeklyRecap);
  const hasSub = useServerFn(hasPushSubscription);
  const testPush = useServerFn(sendTestPush);
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({ queryKey: ["notifications"], queryFn: () => list() });
  const { data: pushState, refetch: refetchPush } = useQuery({
    queryKey: ["push-sub"],
    queryFn: () => hasSub(),
  });

  const [busy, setBusy] = useState(false);

  // Auto-mark-read on visit + trigger weekly recap (idempotent)
  useEffect(() => {
    (async () => {
      try { await recap(); } catch {}
      try { await markAll(); } catch {}
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["notifications-bell"] });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function togglePush() {
    setBusy(true);
    try {
      if (pushState?.subscribed) {
        await disablePush();
        toast.success("Push notifications off");
      } else {
        const r = await enablePush();
        if (!r.ok) { toast.error(r.reason ?? "Couldn't enable push"); return; }
        toast.success("Push notifications on");
      }
      await refetchPush();
    } finally {
      setBusy(false);
    }
  }

  async function onTest() {
    try {
      const r = await testPush();
      if (r.sent > 0) toast.success("Test push sent");
      else toast.error("No active push subscription on this device");
    } catch (e) { toast.error((e as Error).message); }
  }

  async function onDelete(id: string) {
    await del({ data: { id } });
    qc.invalidateQueries({ queryKey: ["notifications"] });
  }

  const items = data?.items ?? [];

  return (
    <div className="max-w-md lg:max-w-6xl mx-auto px-5 lg:px-10 pt-8 lg:pt-10 pb-4">
      <div className="flex items-center gap-2 mb-5">
        <Link to="/dashboard" className="h-9 w-9 -ml-2 rounded-xl flex items-center justify-center text-muted-foreground hover:text-foreground">
          <ChevronLeft className="h-5 w-5" />
        </Link>
        <h1 className="text-2xl font-bold">Notifications</h1>
      </div>

      {/* Push toggle */}
      <div className="leaf-card-tinted flex items-center gap-3">
        <div className={`h-10 w-10 rounded-xl flex items-center justify-center ${pushState?.subscribed ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
          {pushState?.subscribed ? <BellRing className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-medium text-sm">Browser push</div>
          <div className="text-xs text-muted-foreground">
            {pushSupported() ? "Get insights & weekly recaps even when EcoTrack is closed." : "Not supported in this browser."}
          </div>
        </div>
        {pushSupported() && (
          <Button onClick={togglePush} disabled={busy} variant={pushState?.subscribed ? "outline" : "default"} className="rounded-xl h-9 px-3 text-xs">
            {pushState?.subscribed ? "Turn off" : "Enable"}
          </Button>
        )}
      </div>

      {pushState?.subscribed && (
        <button onClick={onTest} className="text-xs text-primary font-medium mt-2 hover:underline">
          Send a test push →
        </button>
      )}

      <div className="mt-6 mb-3 flex items-center justify-between">
        <h2 className="font-display font-semibold">Inbox</h2>
        {items.length > 0 && (
          <button
            onClick={async () => { await markAll(); qc.invalidateQueries({ queryKey: ["notifications"] }); }}
            className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
          >
            <Check className="h-3 w-3" /> Mark all read
          </button>
        )}
      </div>

      {isLoading ? (
        <ListSkeleton rows={4} />
      ) : items.length === 0 ? (
        <div className="leaf-card text-center py-10">
          <Bell className="h-6 w-6 text-muted-foreground mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">No notifications yet.</p>
          <p className="text-xs text-muted-foreground mt-1">We'll ping you with milestones and weekly recaps.</p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          <AnimatePresence initial={false}>
            {items.map((n) => (
              <motion.li
                key={n.id}
                layout
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="leaf-card relative"
              >
                <div className="flex items-start gap-3">
                  <NotifIcon type={n.type} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <div className="font-medium text-sm truncate">{n.title}</div>
                      {!n.read_at && <span className="h-1.5 w-1.5 rounded-full bg-primary shrink-0" />}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{n.body}</p>
                    {n.action_url && (
                      <Link to={n.action_url as "/insights"} className="text-xs font-medium text-primary mt-2 inline-block hover:underline">
                        View →
                      </Link>
                    )}
                  </div>
                  <button onClick={() => onDelete(n.id)} className="h-7 w-7 rounded-lg text-muted-foreground hover:text-warning hover:bg-warning/10 flex items-center justify-center shrink-0" aria-label="Delete">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}

function NotifIcon({ type }: { type: string }) {
  const map: Record<string, { emoji: string; cls: string }> = {
    weekly_recap: { emoji: "📊", cls: "bg-accent-soft" },
    milestone:    { emoji: "🏆", cls: "bg-warning/15" },
    suggestion:   { emoji: "💡", cls: "bg-primary/10" },
    activity:     { emoji: "🌿", cls: "bg-accent-soft" },
    goal:         { emoji: "🎯", cls: "bg-primary/10" },
  };
  const i = map[type] ?? { emoji: "🔔", cls: "bg-muted" };
  return <div className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${i.cls}`}><span className="text-base">{i.emoji}</span></div>;
}
