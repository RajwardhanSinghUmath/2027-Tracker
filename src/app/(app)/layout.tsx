import { redirect } from "next/navigation";
import { getAuthenticatedOwner } from "@/lib/supabase/server";
import { AppShell } from "@/components/app-shell";

export const dynamic = "force-dynamic";

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { configured, user, supabase, unauthorized } = await getAuthenticatedOwner();

  if (!configured) {
    redirect("/login?setup=required");
  }
  if (unauthorized) {
    redirect("/login?error=unauthorized");
  }
  if (!user || !supabase) {
    redirect("/login");
  }

  // Ensure owner's default 2027 goal configuration exists (idempotent, NO fabricated logs)
  const { data: settingsRow } = await supabase
    .from("user_settings")
    .select("active_goal_year, initialized_at")
    .eq("user_id", user.id)
    .maybeSingle();

  let goalYear = settingsRow?.active_goal_year ?? Number(process.env.NEXT_PUBLIC_DEFAULT_GOAL_YEAR ?? 2027);

  if (!settingsRow?.initialized_at) {
    await supabase.rpc("seed_user_defaults", { p_year: goalYear });
    const { data: refreshed } = await supabase
      .from("user_settings")
      .select("active_goal_year")
      .eq("user_id", user.id)
      .maybeSingle();
    if (refreshed?.active_goal_year) goalYear = refreshed.active_goal_year;
  }

  return (
    <AppShell userEmail={user.email ?? "owner"} goalYear={goalYear}>
      {children}
    </AppShell>
  );
}
