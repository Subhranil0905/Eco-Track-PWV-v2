import { createFileRoute, Outlet, redirect, Link, useRouterState } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Home, BarChart3, User, Target, FlaskConical, Bell, Leaf, Sparkles } from "lucide-react";
import { motion } from "framer-motion";
import { useState, createContext, useContext } from "react";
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

const LogSheetCtx = createContext<{ open: () => void }>({ open: () => {} });
export const useLogSheet = () => useContext(LogSheetCtx);

const NAV = [
  { to: "/dashboard", label: "Home", icon: Home },
  { to: "/insights", label: "Insights", icon: BarChart3 },
  { to: "/goals", label: "Goals", icon: Target },
  { to: "/simulator", label: "What-if", icon: FlaskConical },
  { to: "/profile", label: "You", icon: User },
] as const;

function AppShell() {
  const [logOpen, setLogOpen] = useState(false);
  const path = useRouterState({ select: (s) => s.location.pathname });

  return (
    <LogSheetCtx.Provider value={{ open: () => setLogOpen(true) }}>
      <div className="min-h-screen bg-background pb-24 lg:pb-0 lg:pl-64">
        {/* Desktop sidebar */}
        <aside className="hidden lg:flex fixed inset-y-0 left-0 z-40 w-64 flex-col border-r border-border bg-surface/80 backdrop-blur">
          <div className="px-6 pt-7 pb-6 flex items-center gap-2">
            <div className="h-9 w-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center">
              <Leaf className="h-5 w-5" />
            </div>
            <div className="font-display text-lg font-bold tracking-tight">EcoTrack</div>
          </div>

          <button
            type="button"
            onClick={() => setLogOpen(true)}
            className="mx-4 mb-6 flex items-center gap-2 h-11 rounded-xl bg-primary text-primary-foreground px-4 hover:bg-primary-light transition-colors shadow-sm"
          >
            <Sparkles className="h-4 w-4" />
            <span className="text-sm font-medium">Log activity</span>
          </button>

          <nav className="flex-1 px-3 space-y-1">
            {NAV.map((n) => {
              const Icon = n.icon;
              const active = path === n.to;
              return (
                <Link
                  key={n.to}
                  to={n.to}
                  className={`flex items-center gap-3 h-11 px-3 rounded-xl text-sm font-medium transition-colors ${
                    active
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" />
                  {n.label}
                </Link>
              );
            })}
          </nav>

          <Link
            to="/notifications"
            className={`mx-3 mb-6 flex items-center gap-3 h-11 px-3 rounded-xl text-sm font-medium transition-colors ${
              path === "/notifications"
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <Bell className="h-[18px] w-[18px]" />
            Notifications
          </Link>
        </aside>

        <motion.div
          key={path}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
        >
          <Outlet />
          <footer className="mt-10 pb-6 text-center text-[11px] leading-relaxed text-muted-foreground">
            Made in India
            <br />
            by Subhranil Hazra
          </footer>
        </motion.div>

        {/* Mobile bottom nav */}
        <nav className="fixed bottom-0 inset-x-0 z-40 border-t border-border bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/80 lg:hidden">
          <div
            className="max-w-md mx-auto px-2 pt-1 pb-1.5 grid grid-cols-5 items-end"
            style={{ paddingBottom: "max(0.375rem, env(safe-area-inset-bottom))" }}
          >
            <TabLink to="/insights" icon={<BarChart3 className="h-[22px] w-[22px]" />} label="Insights" active={path === "/insights"} />
            <TabLink to="/goals" icon={<Target className="h-[22px] w-[22px]" />} label="Goals" active={path === "/goals"} />
            <CenterTab to="/dashboard" active={path === "/dashboard"} />
            <TabLink to="/simulator" icon={<FlaskConical className="h-[22px] w-[22px]" />} label="What-if" active={path === "/simulator"} />
            <TabLink to="/profile" icon={<User className="h-[22px] w-[22px]" />} label="You" active={path === "/profile"} />
          </div>
        </nav>

        <LogSheet open={logOpen} onOpenChange={setLogOpen} />
      </div>
    </LogSheetCtx.Provider>
  );
}

function TabLink({ to, icon, label, active }: { to: string; icon: React.ReactNode; label: string; active?: boolean }) {
  return (
    <Link
      to={to}
      className={`flex flex-col items-center gap-0.5 min-w-0 h-12 justify-center transition-colors ${active ? "text-primary" : "text-muted-foreground"}`}
    >
      {icon}
      <span className="text-[10px] font-medium truncate">{label}</span>
    </Link>
  );
}

function CenterTab({ to, active }: { to: string; active?: boolean }) {
  return (
    <Link
      to={to}
      className="flex flex-col items-center -mt-5"
      aria-label="Home"
    >
      <div
        className={`h-14 w-14 rounded-full flex items-center justify-center transition-all ${
          active ? "bg-primary text-primary-foreground" : "bg-primary text-primary-foreground"
        }`}
        style={{ boxShadow: "0 -2px 12px rgba(26,92,56,0.25), 0 6px 16px rgba(26,92,56,0.18)" }}
      >
        <Home className="h-7 w-7" strokeWidth={2.2} />
      </div>
      <span className={`text-[10px] font-medium mt-1 ${active ? "text-primary" : "text-muted-foreground"}`}>Home</span>
    </Link>
  );
}
