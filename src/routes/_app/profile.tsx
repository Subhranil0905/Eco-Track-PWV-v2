import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Leaf, LogOut, Bell, ChevronRight } from "lucide-react";
import { CardSkeleton } from "@/components/Skeletons";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_app/profile")({
  component: Profile,
});

function Profile() {
  const { userId } = Route.useRouteContext();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: profile, isLoading } = useQuery({
    queryKey: ["profile-full", userId],
    queryFn: async () => {
      const { data } = await supabase.from("user_profiles").select("*").eq("user_id", userId).maybeSingle();
      return data;
    },
  });

  const { data: stats } = useQuery({
    queryKey: ["stats", userId],
    queryFn: async () => {
      const { data } = await supabase.from("activities").select("calculated_emissions").eq("user_id", userId);
      const total = (data ?? []).reduce((s, r) => s + Number(r.calculated_emissions), 0);
      return { count: data?.length ?? 0, total };
    },
  });

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const initials = (profile?.display_name ?? "U").split(" ").map((s: string) => s[0]).join("").slice(0, 2).toUpperCase();
  const transports: string[] = profile?.transport_modes ?? (profile?.transport ? [profile.transport] : []);
  const diets: string[] = profile?.diet_styles ?? (profile?.diet ? [profile.diet] : []);

  return (
    <div className="max-w-md mx-auto px-5 pt-8 pb-4">
      <h1 className="text-2xl font-bold mb-6">Profile</h1>

      {isLoading ? (
        <>
          <CardSkeleton className="h-20" />
          <div className="grid grid-cols-2 gap-3 mt-5">
            <Skeleton className="h-20 rounded-2xl" />
            <Skeleton className="h-20 rounded-2xl" />
          </div>
        </>
      ) : (
        <>
          <div className="leaf-card flex items-center gap-4">
            <div className="h-14 w-14 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-display font-bold text-lg">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="font-semibold truncate">{profile?.display_name ?? "User"}</div>
              <div className="text-xs text-muted-foreground capitalize truncate">
                {diets.map((d) => d.replace("_", " ")).join(" · ") || "—"}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 mt-5">
            <div className="leaf-card-tinted">
              <div className="text-xs text-muted-foreground uppercase tracking-wider">Logged</div>
              <div className="num-display text-2xl mt-1">{stats?.count ?? 0}</div>
            </div>
            <div className="leaf-card-tinted">
              <div className="text-xs text-muted-foreground uppercase tracking-wider">Total kg</div>
              <div className="num-display text-2xl mt-1">{(stats?.total ?? 0).toFixed(0)}</div>
            </div>
          </div>

          <div className="leaf-card mt-5">
            <div className="flex items-start gap-3">
              <Leaf className="h-5 w-5 text-primary mt-0.5 shrink-0" />
              <div className="min-w-0">
                <div className="font-medium">Carbon profile</div>
                <div className="text-xs text-muted-foreground mt-1">
                  Country: {profile?.country} · Household: {profile?.household_size} · Grid: {Number(profile?.grid_factor ?? 0).toFixed(3)} kg/kWh
                </div>
                {transports.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {transports.map((t) => (
                      <span key={t} className="text-[11px] px-2 py-0.5 rounded-full bg-secondary text-secondary-foreground capitalize">
                        {t.replace("_", " ")}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <Link to="/notifications" className="leaf-card mt-3 flex items-center gap-3 hover:border-primary/40 transition-colors">
            <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
              <Bell className="h-4 w-4 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-medium text-sm">Notifications</div>
              <div className="text-xs text-muted-foreground">Manage push & view inbox</div>
            </div>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </Link>
        </>
      )}

      <Button onClick={signOut} variant="outline" className="w-full h-12 rounded-xl mt-6">
        <LogOut className="h-4 w-4 mr-2" /> Sign out
      </Button>
    </div>
  );
}
