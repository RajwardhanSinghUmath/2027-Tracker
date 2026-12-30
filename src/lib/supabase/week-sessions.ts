// Server helper to ensure the 8 default PPLPP + 3 Run checklist items exist for a week.
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildDefaultWeekRows, type WeeklySessionItem } from "@/lib/domain/weekly";

export async function ensureWeekSessions(
  supabase: SupabaseClient,
  userId: string,
  weekStart: string
): Promise<WeeklySessionItem[]> {
  const { data: existing } = await supabase
    .from("weekly_session_items")
    .select("*")
    .eq("user_id", userId)
    .eq("week_start", weekStart)
    .order("kind")
    .order("scheduled_date");

  if (existing && existing.length >= 8) {
    return existing as WeeklySessionItem[];
  }

  const defaults = buildDefaultWeekRows(userId, weekStart);
  await supabase
    .from("weekly_session_items")
    .upsert(defaults, { onConflict: "user_id,week_start,session_key", ignoreDuplicates: true });

  const { data: refreshed } = await supabase
    .from("weekly_session_items")
    .select("*")
    .eq("user_id", userId)
    .eq("week_start", weekStart)
    .order("kind")
    .order("scheduled_date");

  return (refreshed ?? []) as WeeklySessionItem[];
}
