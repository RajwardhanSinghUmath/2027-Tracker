import { getAuthenticatedOwner } from "@/lib/supabase/server";
import { getLocalDateString, isValidDateString, getIsoDayOfWeek } from "@/lib/dates";
import { TodayClient } from "@/components/today/today-client";
import type {
  BodyMeasurementRow,
  CareerGoalRow,
  CareerSessionRow,
  CareerTaskRow,
  DailyLogRow,
  FocusTimerRow,
  RunLogRow,
  ScheduleException,
  StepLogRow,
  UserSettings,
  WeeklyScheduleSlot,
  WorkoutLogRow,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function TodayPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { user, supabase } = await getAuthenticatedOwner();
  if (!user || !supabase) return null;

  const sp = await searchParams;
  const { data: settingsData } = await supabase
    .from("user_settings")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  const timezone = settingsData?.timezone ?? "Asia/Kolkata";
  const todayStr = getLocalDateString(new Date(), timezone);
  const selectedDate = sp.date && isValidDateString(sp.date) ? sp.date : todayStr;
  const dow = getIsoDayOfWeek(selectedDate);

  const [
    stepRes,
    dailyRes,
    weightRes,
    latestWeightRes,
    scheduleRes,
    exceptionRes,
    workoutsRes,
    runsRes,
    tasksRes,
    sessionsRes,
    goalsRes,
    timerRes,
  ] = await Promise.all([
    supabase
      .from("step_logs")
      .select("*")
      .eq("user_id", user.id)
      .eq("date", selectedDate)
      .order("source"),
    supabase
      .from("daily_logs")
      .select("*")
      .eq("user_id", user.id)
      .eq("date", selectedDate)
      .maybeSingle(),
    supabase
      .from("body_measurements")
      .select("*")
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
    supabase
      .from("weekly_schedule_slots")
      .select("*")
      .eq("user_id", user.id)
      .eq("day_of_week", dow)
      .maybeSingle(),
    supabase
      .from("schedule_exceptions")
      .select("*")
      .eq("user_id", user.id)
      .eq("date", selectedDate)
      .maybeSingle(),
    supabase
      .from("workout_logs")
      .select("*")
      .eq("user_id", user.id)
      .eq("date", selectedDate)
      .order("created_at", { ascending: false }),
    supabase
      .from("run_logs")
      .select("*")
      .eq("user_id", user.id)
      .eq("date", selectedDate)
      .eq("is_planned", false)
      .order("created_at", { ascending: false }),
    supabase
      .from("career_tasks")
      .select("*")
      .eq("user_id", user.id)
      .or(`due_date.eq.${selectedDate},and(due_date.lt.${selectedDate},status.neq.completed,status.neq.dropped)`)
      .order("priority")
      .order("created_at", { ascending: false }),
    supabase
      .from("career_sessions")
      .select("*")
      .eq("user_id", user.id)
      .eq("date", selectedDate)
      .order("created_at", { ascending: false }),
    supabase
      .from("career_goals")
      .select("*")
      .eq("user_id", user.id)
      .eq("status", "in_progress")
      .limit(20),
    supabase
      .from("focus_timers")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  return (
    <TodayClient
      userId={user.id}
      todayStr={todayStr}
      selectedDate={selectedDate}
      settings={settingsData as UserSettings | null}
      initialSteps={(stepRes.data ?? []) as StepLogRow[]}
      initialDailyLog={dailyRes.data as DailyLogRow | null}
      initialBodyMeasurement={weightRes.data as BodyMeasurementRow | null}
      latestWeight={
        latestWeightRes.data?.weight_kg != null
          ? {
              date: latestWeightRes.data.date as string,
              weight_kg: Number(latestWeightRes.data.weight_kg),
            }
          : null
      }
      scheduleSlot={scheduleRes.data as WeeklyScheduleSlot | null}
      scheduleException={exceptionRes.data as ScheduleException | null}
      initialWorkouts={(workoutsRes.data ?? []) as WorkoutLogRow[]}
      initialRuns={(runsRes.data ?? []) as RunLogRow[]}
      initialTasks={(tasksRes.data ?? []) as CareerTaskRow[]}
      initialSessions={(sessionsRes.data ?? []) as CareerSessionRow[]}
      careerGoals={(goalsRes.data ?? []) as CareerGoalRow[]}
      initialTimer={timerRes.data as FocusTimerRow | null}
    />
  );
}
