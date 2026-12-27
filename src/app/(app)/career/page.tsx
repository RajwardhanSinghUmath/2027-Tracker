import { getAuthenticatedOwner } from "@/lib/supabase/server";
import { getLocalDateString, getWeekBounds } from "@/lib/dates";
import { CareerClient } from "@/components/career/career-client";
import type { CareerGoalRow, CareerSessionRow, CareerTaskRow } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function CareerPage() {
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
  const { weekStart, weekEnd } = getWeekBounds(todayStr);

  const [goalsRes, tasksRes, sessionsRes, dsaRes, contestsRes, appsRes, assessmentsRes] =
    await Promise.all([
      supabase.from("career_goals").select("*").eq("user_id", user.id).order("priority").order("created_at", { ascending: false }),
      supabase.from("career_tasks").select("*").eq("user_id", user.id).order("due_date", { ascending: true, nullsFirst: false }),
      supabase.from("career_sessions").select("*").eq("user_id", user.id).order("date", { ascending: false }).limit(100),
      supabase.from("dsa_logs").select("*").eq("user_id", user.id).order("date", { ascending: false }).limit(100),
      supabase.from("contest_logs").select("*").eq("user_id", user.id).order("date", { ascending: false }).limit(50),
      supabase.from("application_logs").select("*").eq("user_id", user.id).order("date_applied", { ascending: false }).limit(100),
      supabase.from("assessment_logs").select("*").eq("user_id", user.id).order("date", { ascending: false }).limit(100),
    ]);

  return (
    <CareerClient
      userId={user.id}
      todayStr={todayStr}
      goalYear={goalYear}
      weekStart={weekStart}
      weekEnd={weekEnd}
      initialGoals={(goalsRes.data ?? []) as CareerGoalRow[]}
      initialTasks={(tasksRes.data ?? []) as CareerTaskRow[]}
      initialSessions={(sessionsRes.data ?? []) as CareerSessionRow[]}
      initialDsa={dsaRes.data ?? []}
      initialContests={contestsRes.data ?? []}
      initialApplications={appsRes.data ?? []}
      initialAssessments={assessmentsRes.data ?? []}
    />
  );
}
