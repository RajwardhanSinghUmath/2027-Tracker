import { getAuthenticatedOwner } from "@/lib/supabase/server";
import { getLocalDateString, getMonthBounds, getWeekBounds, getYearBounds } from "@/lib/dates";
import { calculatePeriodStepSummary } from "@/lib/domain/steps";
import { calculateAnnualRunningSummary, evaluateRaceGoal, RACE_TARGETS } from "@/lib/domain/running";
import { evaluateMainLiftTarget, MAIN_LIFT_TARGETS, type StrengthExerciseHistoryEntry } from "@/lib/domain/strength";
import { calculateWeightSummary } from "@/lib/domain/body";
import { summarizeCareerSessions } from "@/lib/domain/career";
import { ReviewsClient } from "@/components/reviews/reviews-client";
import type { BodyMeasurementRow, RunLogRow, StepLogRow, TestedPrRow, WorkoutLogRow } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function ReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; week?: string; month?: string }>;
}) {
  const { user, supabase } = await getAuthenticatedOwner();
  if (!user || !supabase) return null;

  const sp = await searchParams;
  const { data: settings } = await supabase
    .from("user_settings")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  const tz = settings?.timezone ?? "Asia/Kolkata";
  const goalYear = settings?.active_goal_year ?? 2027;
  const dailyTarget = settings?.daily_step_target ?? 15000;
  const todayStr = getLocalDateString(new Date(), tz);

  const weekRef = sp.week && /^\d{4}-\d{2}-\d{2}$/.test(sp.week) ? sp.week : todayStr;
  const { weekStart, weekEnd } = getWeekBounds(weekRef);

  const monthStr = sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : todayStr.slice(0, 7);
  const [mYear, mMonth] = monthStr.split("-").map(Number);
  const monthBounds = getMonthBounds(mYear!, mMonth!);
  const yearBounds = getYearBounds(goalYear);

  const [
    stepsRes,
    runsRes,
    proofsRes,
    workoutsRes,
    prsRes,
    bodyRes,
    careerSessionsRes,
    careerTasksRes,
    tripsRes,
    swimRes,
    weeklyNoteRes,
    monthlyNoteRes,
  ] = await Promise.all([
    supabase
      .from("step_logs")
      .select("*")
      .eq("user_id", user.id)
      .gte("date", yearBounds.startDate < weekStart ? yearBounds.startDate : weekStart)
      .lte("date", yearBounds.endDate > weekEnd ? yearBounds.endDate : weekEnd),
    supabase.from("run_logs").select("*").eq("user_id", user.id).order("date", { ascending: false }),
    supabase.from("race_goal_proofs").select("distance_key,date,time_s").eq("user_id", user.id),
    supabase
      .from("workout_logs")
      .select("*, workout_exercises(exercise_name,muscle_group,workout_sets(set_type,is_hard_set,reps,load_kg,is_bodyweight,is_assisted))")
      .eq("user_id", user.id)
      .order("date", { ascending: false }),
    supabase.from("tested_prs").select("*").eq("user_id", user.id),
    supabase.from("body_measurements").select("date,weight_kg,waist_cm").eq("user_id", user.id).order("date", { ascending: true }),
    supabase.from("career_sessions").select("*").eq("user_id", user.id),
    supabase.from("career_tasks").select("id,status,completed_at").eq("user_id", user.id),
    supabase.from("trips").select("title,status,start_date").eq("user_id", user.id).eq("goal_year", goalYear),
    supabase.from("swimming_milestones").select("title,status,achieved_date").eq("user_id", user.id).eq("goal_year", goalYear),
    supabase.from("weekly_reviews").select("*").eq("user_id", user.id).eq("week_start", weekStart).maybeSingle(),
    supabase.from("monthly_reviews").select("*").eq("user_id", user.id).eq("year", mYear!).eq("month", mMonth!).maybeSingle(),
  ]);

  const steps = (stepsRes.data ?? []) as StepLogRow[];
  const runs = (runsRes.data ?? []) as RunLogRow[];
  const workouts = (workoutsRes.data ?? []) as WorkoutLogRow[];
  const prs = (prsRes.data ?? []) as TestedPrRow[];
  const bodyRows = ((bodyRes.data ?? []) as BodyMeasurementRow[]).map((b) => ({
    ...b,
    weight_kg: b.weight_kg != null ? Number(b.weight_kg) : null,
    waist_cm: b.waist_cm != null ? Number(b.waist_cm) : null,
  }));
  const sessions = careerSessionsRes.data ?? [];

  // Weekly stats
  const weekSteps = calculatePeriodStepSummary(steps, weekStart, weekEnd, dailyTarget);
  const weekRuns = runs.filter((r) => !r.is_planned && r.date >= weekStart && r.date <= weekEnd);
  const weekRunKm = weekRuns.reduce((s, r) => s + r.distance_m / 1000, 0);
  const weekLongestRunKm = weekRuns.reduce((m, r) => Math.max(m, r.distance_m / 1000), 0);
  const weekWorkouts = workouts.filter((w) => w.date >= weekStart && w.date <= weekEnd);
  const weekWeight = calculateWeightSummary(bodyRows, 70, weekStart, weekEnd);
  const weekCareer = summarizeCareerSessions(sessions, weekStart, weekEnd);

  // Monthly stats
  const monthSteps = calculatePeriodStepSummary(steps, monthBounds.startDate, monthBounds.endDate, dailyTarget);
  const monthRuns = runs.filter((r) => !r.is_planned && r.date >= monthBounds.startDate && r.date <= monthBounds.endDate);
  const monthRunKm = monthRuns.reduce((s, r) => s + r.distance_m / 1000, 0);
  const monthWorkouts = workouts.filter((w) => w.date >= monthBounds.startDate && w.date <= monthBounds.endDate);
  const monthCareer = summarizeCareerSessions(sessions, monthBounds.startDate, monthBounds.endDate);

  // Yearly stats
  const yearSteps = calculatePeriodStepSummary(steps, yearBounds.startDate, yearBounds.endDate, dailyTarget);
  const yearRun = calculateAnnualRunningSummary(runs, goalYear, todayStr, 1000);
  const raceGoals = RACE_TARGETS.map((t) => evaluateRaceGoal(t.key, runs, proofsRes.data ?? []));
  const history: StrengthExerciseHistoryEntry[] = workouts.flatMap((w) =>
    (w.workout_exercises ?? []).map((ex) => ({
      date: w.date,
      workoutId: w.id,
      exerciseName: ex.exercise_name,
      muscleGroup: ex.muscle_group,
      sets: (ex.workout_sets ?? []).map((s) => ({ ...s, load_kg: Number(s.load_kg) })),
    }))
  );
  const liftTargets = MAIN_LIFT_TARGETS.map((def) =>
    evaluateMainLiftTarget(
      def.liftKey,
      def.targetKg,
      prs.map((p) => ({ ...p, load_kg: Number(p.load_kg) })),
      history
    )
  );
  const yearCareer = summarizeCareerSessions(sessions, yearBounds.startDate, yearBounds.endDate);
  const yearWeight = calculateWeightSummary(
    bodyRows.filter((b) => b.date >= yearBounds.startDate && b.date <= yearBounds.endDate),
    70,
    weekStart,
    weekEnd
  );

  return (
    <ReviewsClient
      userId={user.id}
      initialTab={sp.tab ?? "weekly"}
      goalYear={goalYear}
      todayStr={todayStr}
      weekStart={weekStart}
      weekEnd={weekEnd}
      monthStr={monthStr}
      monthYear={mYear!}
      monthNum={mMonth!}
      weeklyData={{
        steps: weekSteps,
        runCount: weekRuns.length,
        runKm: Math.round(weekRunKm * 100) / 100,
        longestRunKm: Math.round(weekLongestRunKm * 100) / 100,
        workoutCount: weekWorkouts.length,
        avgWeightKg: weekWeight.currentWeekAvgKg,
        prevAvgWeightKg: weekWeight.previousWeekAvgKg,
        careerSeconds: weekCareer.totalSeconds,
        careerSessions: weekCareer.sessionCount,
        note: weeklyNoteRes.data,
      }}
      monthlyData={{
        steps: monthSteps,
        runCount: monthRuns.length,
        runKm: Math.round(monthRunKm * 100) / 100,
        workoutCount: monthWorkouts.length,
        careerSeconds: monthCareer.totalSeconds,
        note: monthlyNoteRes.data,
      }}
      yearlyData={{
        steps: yearSteps,
        annualRun: yearRun,
        raceGoals,
        liftTargets,
        weight: yearWeight,
        workoutCount: workouts.filter((w) => w.date >= yearBounds.startDate && w.date <= yearBounds.endDate).length,
        careerSeconds: yearCareer.totalSeconds,
        completedTasks: (careerTasksRes.data ?? []).filter((t) => t.status === "completed").length,
        completedTrips: (tripsRes.data ?? []).filter((t) => t.status === "completed").length,
        completedSwim: (swimRes.data ?? []).filter((m) => m.status === "completed").length,
        totalSwim: (swimRes.data ?? []).length,
      }}
    />
  );
}
