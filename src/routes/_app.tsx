import { createFileRoute, Outlet, redirect, Link, useRouterState } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Home, BarChart3, Plus, User, Target, FlaskConical } from "lucide-react";
import { motion } from "framer-motion";
import { useState } from "react";
import { LogSheet } from "@/components/LogSheet";

export const Route = createFileRoute("/_app")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    const { data: profile } = await supabase
      .from("user_profiles")
      .select("onboarded")
      .eq("user_id", data.user.id)
      .maybeSingle();
    if (!profile?.onboarded) throw redirect({ to: "/onboarding" });
    return { userId: data.user.id };
  },
  component: AppShell,
});

function AppShell() {
  const [logOpen, setLogOpen] = useState(false);
  const path = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div className="min-h-screen bg-background pb-24">
      <motion.div
        key={path}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
      >
        <Outlet />
      </motion.div>

      <nav className="fixed bottom-0 inset-x-0 z-40 border-t border-border bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/80">
        <div
          className="max-w-md mx-auto px-2 py-1.5 flex items-center justify-between gap-1"
          style={{ paddingBottom: "max(0.375rem, env(safe-area-inset-bottom))" }}
        >
          <TabLink to="/dashboard" icon={<Home className="h-5 w-5" />} label="Home" active={path === "/dashboard"} />
          <TabLink to="/insights" icon={<BarChart3 className="h-5 w-5" />} label="Insights" active={path === "/insights"} />
          <button
            onClick={() => setLogOpen(true)}
            aria-label="Log activity"
            className="h-14 w-14 -mt-6 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center shadow-lg shadow-primary/30 hover:bg-primary-light transition-colors shrink-0"
          >
            <Plus className="h-6 w-6" />
          </button>
          <TabLink to="/goals" icon={<Target className="h-5 w-5" />} label="Goals" active={path === "/goals"} />
          <TabLink to="/simulator" icon={<FlaskConical className="h-5 w-5" />} label="What-if" active={path === "/simulator"} />
          <TabLink to="/profile" icon={<User className="h-5 w-5" />} label="You" active={path === "/profile"} />
        </div>
      </nav>

      <LogSheet open={logOpen} onOpenChange={setLogOpen} />
    </div>
  );
}

function TabLink({ to, icon, label, active }: { to: string; icon: React.ReactNode; label: string; active?: boolean }) {
  return (
    <Link
      to={to}
      className={`flex flex-col items-center gap-0.5 flex-1 min-w-0 py-1.5 transition-colors ${active ? "text-primary" : "text-muted-foreground"}`}
    >
      {icon}
      <span className="text-[10px] font-medium truncate">{label}</span>
    </Link>
  );
}
