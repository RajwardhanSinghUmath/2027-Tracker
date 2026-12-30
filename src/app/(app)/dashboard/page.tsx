import { getAuthenticatedOwner } from "@/lib/supabase/server";
import { addDays, getLocalDateString, getWeekBounds } from "@/lib/dates";
import { buildWeightTrend } from "@/lib/domain/body";
import { DashboardSimpleClient } from "@/components/dashboard/dashboard-simple-client";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const { user, supabase } = await getAuthenticatedOwner();
  if (!user || !supabase) return null;

  const { data: settings } = await supabase
    .from("user_settings")
    .select("timezone, active_goal_year")
    .eq("user_id", user.id)
    .maybeSingle();

  const tz = settings?.timezone ?? "Asia/Kolkata";
  const goalYear = settings?.active_goal_year ?? 2027;
  const todayStr = getLocalDateString(new Date(), tz);
  const { weekStart } = getWeekBounds(todayStr);
  const last14Start = addDays(todayStr, -13);
  const weeksAgoStart = addDays(weekStart, -7 * 7); // 8 weeks

  const [liftsRes, runsRes, weightsRes, studyRes, weeklyItemsRes] = await Promise.all([
    supabase
      .from("tested_prs")
      .select("date, lift_key, load_kg")
      .eq("user_id", user.id)
      .in("lift_key", ["bench", "squat", "deadlift"])
      .order("date", { ascending: true }),
    supabase
      .from("race_goal_proofs")
      .select("date, distance_key, time_s")
      .eq("user_id", user.id)
      .in("distance_key", ["5k", "10k", "hm", "marathon"])
      .order("date", { ascending: true }),
    supabase
      .from("body_measurements")
      .select("date, weight_kg")
      .eq("user_id", user.id)
      .not("weight_kg", "is", null)
      .order("date", { ascending: true }),
    supabase
      .from("daily_study_logs")
      .select("date, hours")
      .eq("user_id", user.id)
      .gte("date", weeksAgoStart)
      .order("date", { ascending: true }),
    supabase
      .from("weekly_session_items")
      .select("week_start, kind, status")
      .eq("user_id", user.id)
      .gte("week_start", weeksAgoStart)
      .lte("week_start", weekStart),
  ]);

  const lifts = (liftsRes.data ?? []).map((l) => ({
    date: l.date as string,
    lift_key: l.lift_key as string,
    load_kg: Number(l.load_kg),
  }));

  const runs = (runsRes.data ?? []).map((r) => ({
    date: r.date as string,
    distance_key: r.distance_key as string,
    time_s: Number(r.time_s),
  }));

  const weights = (weightsRes.data ?? []).map((w) => ({
    date: w.date as string,
    weight_kg: Number(w.weight_kg),
  }));

  const weightTrend = buildWeightTrend(weights, 7).map((p) => ({
    date: p.date.slice(5),
    weight: p.weight_kg,
    ma7: p.ma7,
    hasLongGapBefore: p.hasLongGapBefore,
  }));

  // Last 14 days study hours
  const studyMap = new Map(
    (studyRes.data ?? []).map((s) => [s.date as string, Number(s.hours)])
  );
  const dailyStudy: { date: string; hours: number | null }[] = [];
  for (let i = 0; i < 14; i++) {
    const d = addDays(last14Start, i);
    dailyStudy.push({ date: d.slice(5), hours: studyMap.has(d) ? studyMap.get(d)! : null });
  }

  // Last 8 weeks checklist completion + weekly study hours
  const weeklyStats: { week: string; liftsDone: number; runsDone: number; studyHours: number }[] = [];
  for (let i = 7; i >= 0; i--) {
    const ws = addDays(weekStart, -7 * i);
    const we = addDays(ws, 6);
    const wItems = (weeklyItemsRes.data ?? []).filter((it) => it.week_start === ws);
    const liftsDone = wItems.filter((it) => it.kind === "lift" && it.status === "done").length;
    const runsDone = wItems.filter((it) => it.kind === "run" && it.status === "done").length;
    let studyHours = 0;
    for (const [d, h] of studyMap.entries()) {
      if (d >= ws && d <= we) studyHours += h;
    }
    weeklyStats.push({
      week: ws.slice(5),
      liftsDone,
      runsDone,
      studyHours: Math.round(studyHours * 100) / 100,
    });
  }

  return (
    <DashboardSimpleClient
      goalYear={goalYear}
      lifts={lifts}
      runs={runs}
      weightTrend={weightTrend}
      latestWeight={weights[weights.length - 1] ?? null}
      dailyStudy={dailyStudy}
      weeklyStats={weeklyStats}
    />
  );
}
