import { getAuthenticatedOwner } from "@/lib/supabase/server";
import { getLocalDateString } from "@/lib/dates";
import { TrainingNav } from "@/components/training/training-nav";
import { RunningClient } from "@/components/training/running-client";
import type { RunLogRow } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function RunningPage() {
  const { user, supabase } = await getAuthenticatedOwner();
  if (!user || !supabase) return null;

  const { data: settings } = await supabase
    .from("user_settings")
    .select("timezone, active_goal_year, distance_unit")
    .eq("user_id", user.id)
    .maybeSingle();

  const tz = settings?.timezone ?? "Asia/Kolkata";
  const goalYear = settings?.active_goal_year ?? 2027;
  const distanceUnit = (settings?.distance_unit === "mi" ? "mi" : "km") as "km" | "mi";
  const todayStr = getLocalDateString(new Date(), tz);

  const [{ data: runs }, { data: proofs }, { data: targetGoal }] = await Promise.all([
    supabase
      .from("run_logs")
      .select("*")
      .eq("user_id", user.id)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("race_goal_proofs")
      .select("*")
      .eq("user_id", user.id)
      .order("date", { ascending: false }),
    supabase
      .from("goals")
      .select("target_numeric")
      .eq("user_id", user.id)
      .eq("goal_year", goalYear)
      .eq("key", "annual_run_distance")
      .maybeSingle(),
  ]);

  const targetKm = targetGoal?.target_numeric ? Number(targetGoal.target_numeric) : 1000;

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Training</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Running log, annual {targetKm.toLocaleString()} km target, strict sub-time race goals & PBs.
        </p>
      </div>
      <TrainingNav />
      <RunningClient
        todayStr={todayStr}
        goalYear={goalYear}
        distanceUnit={distanceUnit}
        annualTargetKm={targetKm}
        initialRuns={(runs ?? []) as RunLogRow[]}
        initialProofs={(proofs ?? []) as { id: string; distance_key: string; date: string; time_s: number; proof_notes: string | null }[]}
      />
    </div>
  );
}
