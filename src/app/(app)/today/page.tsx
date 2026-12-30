import { getAuthenticatedOwner } from "@/lib/supabase/server";
import { ensureWeekSessions } from "@/lib/supabase/week-sessions";
import { getLocalDateString, getWeekBounds, isValidDateString } from "@/lib/dates";
import { TodaySimpleClient } from "@/components/today/today-simple-client";

export const dynamic = "force-dynamic";

export default async function TodayPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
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
  const selectedDate = sp.date && isValidDateString(sp.date) ? sp.date : todayStr;
  const { weekStart, weekEnd, dates } = getWeekBounds(selectedDate);

  const [weekSessions, studyRes, weightRes, latestWeightRes] = await Promise.all([
    ensureWeekSessions(supabase, user.id, weekStart),
    supabase
      .from("daily_study_logs")
      .select("date, hours, notes")
      .eq("user_id", user.id)
      .gte("date", weekStart)
      .lte("date", weekEnd),
    supabase
      .from("body_measurements")
      .select("date, weight_kg")
      .eq("user_id", user.id)
      .eq("date", selectedDate)
      .maybeSingle(),
    supabase
      .from("body_measurements")
      .select("date, weight_kg")
      .eq("user_id", user.id)
      .not("weight_kg", "is", null)
      .order("date", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const studyMap = studyRes.data ?? [];
  const todayStudy = studyMap.find((s) => s.date === selectedDate) ?? null;
  const weekStudyHours = studyMap.reduce((sum, s) => sum + Number(s.hours), 0);

  return (
    <TodaySimpleClient
      userId={user.id}
      todayStr={todayStr}
      selectedDate={selectedDate}
      weekStart={weekStart}
      weekEnd={weekEnd}
      weekDates={dates}
      initialSessions={weekSessions}
      initialStudyHours={todayStudy ? Number(todayStudy.hours) : null}
      initialStudyNotes={todayStudy?.notes ?? ""}
      initialWeekStudyHours={Math.round(weekStudyHours * 100) / 100}
      initialWeightKg={weightRes.data?.weight_kg != null ? Number(weightRes.data.weight_kg) : null}
      latestWeight={
        latestWeightRes.data?.weight_kg != null
          ? { date: latestWeightRes.data.date as string, weight_kg: Number(latestWeightRes.data.weight_kg) }
          : null
      }
    />
  );
}
