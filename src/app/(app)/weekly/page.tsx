import { getAuthenticatedOwner } from "@/lib/supabase/server";
import { ensureWeekSessions } from "@/lib/supabase/week-sessions";
import { getLocalDateString, getWeekBounds, isValidDateString } from "@/lib/dates";
import { WeeklyClient } from "@/components/weekly/weekly-client";

export const dynamic = "force-dynamic";

export default async function WeeklyPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string }>;
}) {
  const { user, supabase } = await getAuthenticatedOwner();
  if (!user || !supabase) return null;

  const sp = await searchParams;
  const { data: settings } = await supabase
    .from("user_settings")
    .select("timezone")
    .eq("user_id", user.id)
    .maybeSingle();

  const tz = settings?.timezone ?? "Asia/Kolkata";
  const todayStr = getLocalDateString(new Date(), tz);
  const weekRef = sp.week && isValidDateString(sp.week) ? sp.week : todayStr;
  const { weekStart, weekEnd, dates } = getWeekBounds(weekRef);

  const [sessions, studyRes] = await Promise.all([
    ensureWeekSessions(supabase, user.id, weekStart),
    supabase
      .from("daily_study_logs")
      .select("date, hours")
      .eq("user_id", user.id)
      .gte("date", weekStart)
      .lte("date", weekEnd),
  ]);

  return (
    <WeeklyClient
      userId={user.id}
      todayStr={todayStr}
      weekStart={weekStart}
      weekEnd={weekEnd}
      weekDates={dates}
      initialSessions={sessions}
      studyByDate={Object.fromEntries(
        (studyRes.data ?? []).map((r) => [r.date as string, Number(r.hours)])
      )}
    />
  );
}
