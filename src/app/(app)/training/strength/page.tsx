import { getAuthenticatedOwner } from "@/lib/supabase/server";
import { getLocalDateString } from "@/lib/dates";
import { TrainingNav } from "@/components/training/training-nav";
import { StrengthClient } from "@/components/training/strength-client";
import type { TestedPrRow, WorkoutLogRow, WorkoutTemplateRow } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function StrengthPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; type?: string; new?: string; edit?: string }>;
}) {
  const { user, supabase } = await getAuthenticatedOwner();
  if (!user || !supabase) return null;

  const sp = await searchParams;
  const { data: settings } = await supabase
    .from("user_settings")
    .select("timezone, weight_unit")
    .eq("user_id", user.id)
    .maybeSingle();
  const todayStr = getLocalDateString(new Date(), settings?.timezone ?? "Asia/Kolkata");
  const weightUnit = (settings?.weight_unit === "lb" ? "lb" : "kg") as "kg" | "lb";

  const [{ data: workouts }, { data: templates }, { data: prs }] = await Promise.all([
    supabase
      .from("workout_logs")
      .select("*, workout_exercises(*, workout_sets(*))")
      .eq("user_id", user.id)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("workout_templates")
      .select("*")
      .eq("user_id", user.id)
      .order("name"),
    supabase
      .from("tested_prs")
      .select("*")
      .eq("user_id", user.id)
      .order("date", { ascending: false }),
  ]);

  // Ensure nested arrays are sorted by position
  const normalizedWorkouts = ((workouts ?? []) as WorkoutLogRow[]).map((w) => ({
    ...w,
    workout_exercises: [...(w.workout_exercises ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((ex) => ({
        ...ex,
        workout_sets: [...(ex.workout_sets ?? [])].sort((a, b) => a.position - b.position),
      })),
  }));

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Training</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Strength logging, templates, exercise history, tested 1RM vs estimated 1RM.
        </p>
      </div>
      <TrainingNav />
      <StrengthClient
        userId={user.id}
        todayStr={todayStr}
        weightUnit={weightUnit}
        initialDate={sp.date}
        initialType={sp.type as WorkoutLogRow["workout_type"] | undefined}
        autoOpenNew={sp.new === "1"}
        autoEditId={sp.edit}
        initialWorkouts={normalizedWorkouts}
        initialTemplates={(templates ?? []) as WorkoutTemplateRow[]}
        initialPrs={(prs ?? []) as TestedPrRow[]}
      />
    </div>
  );
}
