import { getAuthenticatedOwner } from "@/lib/supabase/server";
import { SettingsClient } from "@/components/settings/settings-client";
import type { UserSettings } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { user, supabase } = await getAuthenticatedOwner();
  if (!user || !supabase) return null;

  const [settingsRes, yearsRes, sourcesRes, importsRes] = await Promise.all([
    supabase.from("user_settings").select("*").eq("user_id", user.id).maybeSingle(),
    supabase.from("goal_years").select("*").eq("user_id", user.id).order("year", { ascending: false }),
    supabase.from("activity_sources").select("*").eq("user_id", user.id).order("provider"),
    supabase.from("import_records").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(10),
  ]);

  return (
    <SettingsClient
      userId={user.id}
      userEmail={user.email ?? ""}
      initialSettings={settingsRes.data as UserSettings | null}
      initialGoalYears={(yearsRes.data ?? []) as { id: string; year: number; label: string | null; is_active: boolean }[]}
      initialSources={(sourcesRes.data ?? []) as { id: string; provider: string; label: string; is_connected: boolean; config: { note?: string } }[]}
      initialImports={(importsRes.data ?? []) as { id: string; dataset: string; file_name: string | null; inserted_count: number; updated_count: number; skipped_count: number; created_at: string }[]}
    />
  );
}
