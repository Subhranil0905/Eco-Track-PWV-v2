import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Leaf, LogOut, Bell, ChevronRight, Pencil } from "lucide-react";
import { CardSkeleton } from "@/components/Skeletons";
import { Skeleton } from "@/components/ui/skeleton";
import { CarbonProfileSheet } from "@/components/CarbonProfileSheet";
import { useState } from "react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/_app/profile")({
  component: Profile,
});

function Profile() {
  const { userId } = Route.useRouteContext();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const [confirmOut, setConfirmOut] = useState(false);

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
    <div className="max-w-md lg:max-w-6xl mx-auto px-5 lg:px-10 pt-8 lg:pt-10 pb-4">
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
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-medium">My Carbon Profile</div>
                  <button
                    onClick={() => setEditOpen(true)}
                    className="text-xs font-medium text-primary hover:underline flex items-center gap-1"
                  >
                    <Pencil className="h-3 w-3" /> Edit
                  </button>
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {profile?.country?.replace("_", " ")} · Household {profile?.household_size} · Grid {Number(profile?.grid_factor ?? 0).toFixed(3)} kg/kWh
                  {profile?.monthly_kwh ? ` · ${profile.monthly_kwh} kWh/mo` : ""}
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
                {diets.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {diets.map((d) => (
                      <span key={d} className="text-[11px] px-2 py-0.5 rounded-full bg-accent-soft text-primary capitalize">
                        {d.replace("_", " ")}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <Link to="/history" className="leaf-card mt-3 flex items-center gap-3 hover:border-primary/40 transition-colors">
            <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
              <ChevronRight className="h-4 w-4 text-primary rotate-180" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-medium text-sm">Activity history</div>
              <div className="text-xs text-muted-foreground">Browse, review, and delete past activities</div>
            </div>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </Link>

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

      <Button
        onClick={() => setConfirmOut(true)}
        variant="outline"
        className="w-full h-12 rounded-xl mt-6 border-[#E53935] text-[#E53935] hover:bg-[#E53935]/5 hover:text-[#E53935]"
      >
        <LogOut className="h-4 w-4 mr-2" /> Log out
      </Button>

      <p className="text-center text-xs text-muted-foreground mt-8">
        Made in India <span aria-hidden>🇮🇳</span> by Subhranil Hazra
      </p>

      <CarbonProfileSheet open={editOpen} onOpenChange={setEditOpen} userId={userId} profile={profile} />

      <AlertDialog open={confirmOut} onOpenChange={setConfirmOut}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Log out?</AlertDialogTitle>
            <AlertDialogDescription>You'll need to sign back in to keep tracking.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={signOut} className="bg-[#E53935] hover:bg-[#C62828]">Log out</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
