import { getAuthenticatedOwner } from "@/lib/supabase/server";
import { getLocalDateString } from "@/lib/dates";
import { ExperiencesClient } from "@/components/experiences/experiences-client";
import type { SwimmingMilestoneRow, SwimmingStatusRow, TripRow } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function ExperiencesPage() {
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

  const [tripsRes, swimStatusRes, milestonesRes] = await Promise.all([
    supabase
      .from("trips")
      .select("*")
      .eq("user_id", user.id)
      .eq("goal_year", goalYear)
      .order("start_date", { ascending: true, nullsFirst: false }),
    supabase
      .from("swimming_status")
      .select("*")
      .eq("user_id", user.id)
      .eq("goal_year", goalYear)
      .maybeSingle(),
    supabase
      .from("swimming_milestones")
      .select("*")
      .eq("user_id", user.id)
      .eq("goal_year", goalYear)
      .order("position", { ascending: true }),
  ]);

  return (
    <ExperiencesClient
      userId={user.id}
      goalYear={goalYear}
      todayStr={todayStr}
      initialTrips={(tripsRes.data ?? []) as TripRow[]}
      initialSwimStatus={swimStatusRes.data as SwimmingStatusRow | null}
      initialMilestones={(milestonesRes.data ?? []) as SwimmingMilestoneRow[]}
    />
  );
}
