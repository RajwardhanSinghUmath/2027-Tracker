import { getAuthenticatedOwner } from "@/lib/supabase/server";
import { getLocalDateString } from "@/lib/dates";
import { TrainingNav } from "@/components/training/training-nav";
import { BodyClient } from "@/components/training/body-client";
import type { BodyMeasurementRow } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function BodyPage() {
  const { user, supabase } = await getAuthenticatedOwner();
  if (!user || !supabase) return null;

  const { data: settings } = await supabase
    .from("user_settings")
    .select("timezone, active_goal_year, weight_unit")
    .eq("user_id", user.id)
    .maybeSingle();

  const tz = settings?.timezone ?? "Asia/Kolkata";
  const goalYear = settings?.active_goal_year ?? 2027;
  const todayStr = getLocalDateString(new Date(), tz);

  const [{ data: measurements }, { data: photos }, { data: weightGoal }] = await Promise.all([
    supabase
      .from("body_measurements")
      .select("*")
      .eq("user_id", user.id)
      .order("date", { ascending: false }),
    supabase
      .from("progress_photos")
      .select("*")
      .eq("user_id", user.id)
      .order("date", { ascending: false }),
    supabase
      .from("goals")
      .select("target_numeric")
      .eq("user_id", user.id)
      .eq("goal_year", goalYear)
      .eq("key", "body_weight_target")
      .maybeSingle(),
  ]);

  const targetKg = weightGoal?.target_numeric ? Number(weightGoal.target_numeric) : 70;

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Training</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Body weight trends (7d/30d moving averages), waist & optional measurements, private progress photos.
        </p>
      </div>
      <TrainingNav />
      <BodyClient
        userId={user.id}
        todayStr={todayStr}
        targetKg={targetKg}
        initialMeasurements={((measurements ?? []) as BodyMeasurementRow[]).map((m) => ({
          ...m,
          weight_kg: m.weight_kg != null ? Number(m.weight_kg) : null,
          waist_cm: m.waist_cm != null ? Number(m.waist_cm) : null,
          chest_cm: m.chest_cm != null ? Number(m.chest_cm) : null,
          arm_relaxed_cm: m.arm_relaxed_cm != null ? Number(m.arm_relaxed_cm) : null,
          arm_flexed_cm: m.arm_flexed_cm != null ? Number(m.arm_flexed_cm) : null,
          thigh_cm: m.thigh_cm != null ? Number(m.thigh_cm) : null,
          calf_cm: m.calf_cm != null ? Number(m.calf_cm) : null,
          neck_cm: m.neck_cm != null ? Number(m.neck_cm) : null,
          body_fat_pct: m.body_fat_pct != null ? Number(m.body_fat_pct) : null,
        }))}
        initialPhotos={
          (photos ?? []) as {
            id: string;
            date: string;
            storage_path: string;
            pose: string;
            notes: string | null;
          }[]
        }
      />
    </div>
  );
}
