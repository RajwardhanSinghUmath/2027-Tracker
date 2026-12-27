import { getAuthenticatedOwner } from "@/lib/supabase/server";
import { addDays, getLocalDateString, getWeekBounds, getYearBounds } from "@/lib/dates";
import { calculatePeriodStepSummary } from "@/lib/domain/steps";
import { calculateAnnualRunningSummary, evaluateRaceGoal, RACE_TARGETS } from "@/lib/domain/running";
import { evaluateMainLiftTarget, MAIN_LIFT_TARGETS, type StrengthExerciseHistoryEntry } from "@/lib/domain/strength";
import { buildWeightTrend, calculateWeightSummary } from "@/lib/domain/body";
import { summarizeCareerSessions } from "@/lib/domain/career";
import { DashboardClient } from "@/components/dashboard/dashboard-client";
import type {
  BodyMeasurementRow,
  CareerGoalRow,
  CareerSessionRow,
  CareerTaskRow,
  RunLogRow,
  StepLogRow,
  TestedPrRow,
  TripRow,
  WorkoutLogRow,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const { user, supabase } = await getAuthenticatedOwner();
  if (!user || !supabase) return null;

  const { data: settings } = await supabase
    .from("user_settings")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  const tz = settings?.timezone ?? "Asia/Kolkata";
  const goalYear = settings?.active_goal_year ?? 2027;
  const dailyStepTarget = settings?.daily_step_target ?? 15000;
  const distanceUnit = (settings?.distance_unit === "mi" ? "mi" : "km") as "km" | "mi";
  const weightUnit = (settings?.weight_unit === "lb" ? "lb" : "kg") as "kg" | "lb";
  const todayStr = getLocalDateString(new Date(), tz);
  const { weekStart, weekEnd } = getWeekBounds(todayStr);
  const yearBounds = getYearBounds(goalYear);
  const last14Start = addDays(todayStr, -13);

  const [
    stepsRes,
    runsRes,
    proofsRes,
    workoutsRes,
    prsRes,
    bodyRes,
    careerGoalsRes,
    careerTasksRes,
    careerSessionsRes,
    tripsRes,
    swimStatusRes,
    swimMilestonesRes,
  ] = await Promise.all([
    supabase
      .from("step_logs")
      .select("*")
      .eq("user_id", user.id)
      .gte("date", last14Start < yearBounds.startDate ? last14Start : yearBounds.startDate)
      .lte("date", todayStr > yearBounds.endDate ? todayStr : yearBounds.endDate),
    supabase.from("run_logs").select("*").eq("user_id", user.id).order("date", { ascending: false }),
    supabase.from("race_goal_proofs").select("distance_key,date,time_s").eq("user_id", user.id),
    supabase
      .from("workout_logs")
      .select("*, workout_exercises(exercise_name,muscle_group,workout_sets(set_type,is_hard_set,reps,load_kg,is_bodyweight,is_assisted))")
      .eq("user_id", user.id)
      .order("date", { ascending: false })
      .limit(60),
    supabase.from("tested_prs").select("*").eq("user_id", user.id),
    supabase
      .from("body_measurements")
      .select("date,weight_kg,waist_cm")
      .eq("user_id", user.id)
      .order("date", { ascending: true }),
    supabase.from("career_goals").select("*").eq("user_id", user.id).eq("goal_year", goalYear),
    supabase
      .from("career_tasks")
      .select("*")
      .eq("user_id", user.id)
      .neq("status", "completed")
      .neq("status", "dropped")
      .not("due_date", "is", null)
      .order("due_date", { ascending: true })
      .limit(6),
    supabase.from("career_sessions").select("*").eq("user_id", user.id).order("date", { ascending: false }).limit(200),
    supabase.from("trips").select("*").eq("user_id", user.id).eq("goal_year", goalYear),
    supabase.from("swimming_status").select("status").eq("user_id", user.id).eq("goal_year", goalYear).maybeSingle(),
    supabase.from("swimming_milestones").select("status").eq("user_id", user.id).eq("goal_year", goalYear),
  ]);

  const steps = (stepsRes.data ?? []) as StepLogRow[];
  const runs = (runsRes.data ?? []) as RunLogRow[];
  const workouts = (workoutsRes.data ?? []) as WorkoutLogRow[];
  const prs = (prsRes.data ?? []) as TestedPrRow[];
  const bodyRows = ((bodyRes.data ?? []) as BodyMeasurementRow[]).map((b) => ({
    ...b,
    weight_kg: b.weight_kg != null ? Number(b.weight_kg) : null,
  }));
  const careerGoals = (careerGoalsRes.data ?? []) as CareerGoalRow[];
  const upcomingTasks = (careerTasksRes.data ?? []) as CareerTaskRow[];
  const careerSessions = (careerSessionsRes.data ?? []) as CareerSessionRow[];
  const trips = (tripsRes.data ?? []) as TripRow[];

  const weekStepSummary = calculatePeriodStepSummary(steps, weekStart, weekEnd, dailyStepTarget);
  const last14StepSummary = calculatePeriodStepSummary(steps, last14Start, todayStr, dailyStepTarget);
  const annualRun = calculateAnnualRunningSummary(runs, goalYear, todayStr, 1000);
  const raceGoals = RACE_TARGETS.map((t) =>
    evaluateRaceGoal(t.key, runs, proofsRes.data ?? [])
  );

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

  const weightSummary = calculateWeightSummary(bodyRows, 70, weekStart, weekEnd);
  const weightTrend = buildWeightTrend(bodyRows, 7).slice(-45).map((p) => ({
    date: p.date.slice(5),
    weight: p.weight_kg,
    ma7: p.ma7,
    hasLongGapBefore: p.hasLongGapBefore,
  }));

  const careerWeek = summarizeCareerSessions(careerSessions, weekStart, weekEnd);
  const careerMonthStart = `${todayStr.slice(0, 7)}-01`;
  const careerMonth = summarizeCareerSessions(careerSessions, careerMonthStart, todayStr);

  // Monthly running chart
  const monthLabels = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const monthlyRunTotals = new Array<number>(12).fill(0);
  for (const r of runs) {
    if (r.is_planned || r.distance_m <= 0 || !r.date.startsWith(`${goalYear}-`)) continue;
    const m = Number(r.date.slice(5, 7)) - 1;
    if (m >= 0 && m < 12) monthlyRunTotals[m]! += r.distance_m / 1000;
  }
  const monthlyRunData = monthLabels.map((m, i) => ({ month: m, km: Math.round(monthlyRunTotals[i]! * 10) / 10 }));

  // Recent activity feed
  const recentFeed = [
    ...runs.filter((r) => !r.is_planned).slice(0, 4).map((r) => ({
      date: r.date,
      category: "Running",
      title: `${r.run_type} run — ${(r.distance_m / 1000).toFixed(2)} km`,
    })),
    ...workouts.slice(0, 4).map((w) => ({
      date: w.date,
      category: "Strength",
      title: `${w.title || w.workout_type} workout`,
    })),
    ...careerSessions.slice(0, 4).map((s) => ({
      date: s.date,
      category: "Career",
      title: `${s.topic} (${Math.round(s.duration_s / 60)}m)`,
    })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 8);

  const swimMilestones = swimMilestonesRes.data ?? [];
  const swimDone = swimMilestones.filter((m) => m.status === "completed").length;

  return (
    <DashboardClient
      goalYear={goalYear}
      todayStr={todayStr}
      dailyStepTarget={dailyStepTarget}
      distanceUnit={distanceUnit}
      weightUnit={weightUnit}
      weekStepSummary={weekStepSummary}
      last14Steps={last14StepSummary.days.map((d) => ({
        date: d.date.slice(5),
        steps: d.steps,
      }))}
      annualRun={annualRun}
      monthlyRunData={monthlyRunData}
      raceGoals={raceGoals}
      liftTargets={liftTargets}
      weightSummary={weightSummary}
      weightTrend={weightTrend}
      career={{
        activeGoals: careerGoals.filter((g) => g.status !== "completed" && g.status !== "dropped").length,
        completedGoals: careerGoals.filter((g) => g.status === "completed").length,
        weekSeconds: careerWeek.totalSeconds,
        monthSeconds: careerMonth.totalSeconds,
        byCategory: careerMonth.byCategory,
      }}
      upcomingTasks={upcomingTasks}
      trips={{
        completed: trips.filter((t) => t.status === "completed").length,
        total: trips.length,
      }}
      swimming={{
        status: swimStatusRes.data?.status ?? "active",
        completed: swimDone,
        total: swimMilestones.length,
      }}
      recentFeed={recentFeed}
    />
  );
}
