import { getAuthenticatedOwner } from "@/lib/supabase/server";
import { getLocalDateString } from "@/lib/dates";
import { PrsClient } from "@/components/prs/prs-client";

export const dynamic = "force-dynamic";

export default async function PrsPage() {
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

  const [liftsRes, runsRes, weightsRes] = await Promise.all([
    supabase
      .from("tested_prs")
      .select("id, date, lift_key, load_kg, notes")
      .eq("user_id", user.id)
      .in("lift_key", ["bench", "squat", "deadlift"])
      .order("date", { ascending: false }),
    supabase
      .from("race_goal_proofs")
      .select("id, date, distance_key, time_s, proof_notes")
      .eq("user_id", user.id)
      .in("distance_key", ["5k", "10k", "hm", "marathon"])
      .order("date", { ascending: false }),
    supabase
      .from("body_measurements")
      .select("id, date, weight_kg, notes")
      .eq("user_id", user.id)
      .not("weight_kg", "is", null)
      .order("date", { ascending: false }),
  ]);

  return (
    <PrsClient
      userId={user.id}
      todayStr={todayStr}
      goalYear={goalYear}
      initialLifts={(liftsRes.data ?? []).map((l) => ({
        ...l,
        load_kg: Number(l.load_kg),
      }))}
      initialRuns={runsRes.data ?? []}
      initialWeights={(weightsRes.data ?? []).map((w) => ({
        ...w,
        weight_kg: Number(w.weight_kg),
      }))}
    />
  );
}
