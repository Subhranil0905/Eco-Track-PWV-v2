import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Leaf, LogOut } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

export const Route = createFileRoute("/_app/profile")({
  component: Profile,
});

function Profile() {
  const { userId } = Route.useRouteContext();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: profile } = useQuery({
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

  return (
    <div className="max-w-md mx-auto px-5 pt-8 pb-4">
      <h1 className="text-2xl font-bold mb-6">Profile</h1>

      <div className="leaf-card flex items-center gap-4">
        <div className="h-14 w-14 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-display font-bold text-lg">
          {initials}
        </div>
        <div>
          <div className="font-semibold">{profile?.display_name ?? "User"}</div>
          <div className="text-xs text-muted-foreground capitalize">{profile?.diet?.replace("_", " ")} · {profile?.transport?.replace("_", " ")}</div>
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
          <Leaf className="h-5 w-5 text-primary mt-0.5" />
          <div>
            <div className="font-medium">Carbon profile</div>
            <div className="text-xs text-muted-foreground mt-1">
              Country: {profile?.country} · Household: {profile?.household_size} · Grid: {Number(profile?.grid_factor ?? 0).toFixed(3)} kg/kWh
            </div>
          </div>
        </div>
      </div>

      <Button onClick={signOut} variant="outline" className="w-full h-12 rounded-xl mt-6">
        <LogOut className="h-4 w-4 mr-2" /> Sign out
      </Button>
    </div>
  );
}
