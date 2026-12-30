import { getAuthenticatedOwner } from "@/lib/supabase/server";
import { SettingsSimpleClient } from "@/components/settings/settings-simple-client";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { user, supabase } = await getAuthenticatedOwner();
  if (!user || !supabase) return null;

  const { data: settings } = await supabase
    .from("user_settings")
    .select("timezone, active_goal_year")
    .eq("user_id", user.id)
    .maybeSingle();

  return (
    <SettingsSimpleClient
      userId={user.id}
      userEmail={user.email ?? ""}
      initialGoalYear={settings?.active_goal_year ?? 2027}
      initialTimezone={settings?.timezone ?? "Asia/Kolkata"}
    />
  );
}
