import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireOwnerApi } from "@/lib/supabase/api-auth";
import { workoutLogSchema } from "@/lib/validation";

async function insertExercisesAndSets(
  supabase: SupabaseClient,
  userId: string,
  workoutId: string,
  exercises: {
    exercise_name: string;
    equipment?: string | null;
    muscle_group?: string | null;
    superset_group?: string | null;
    notes?: string | null;
    sets: {
      set_type: "warmup" | "working" | "drop" | "failure";
      is_hard_set: boolean;
      reps: number;
      load_kg: number;
      is_bodyweight: boolean;
      is_assisted: boolean;
      rpe?: number | null;
      rir?: number | null;
      rest_s?: number | null;
      notes?: string | null;
    }[];
  }[]
) {
  for (let i = 0; i < exercises.length; i++) {
    const ex = exercises[i]!;
    const { data: exRow, error: exErr } = await supabase
      .from("workout_exercises")
      .insert({
        user_id: userId,
        workout_id: workoutId,
        position: i,
        exercise_name: ex.exercise_name,
        equipment: ex.equipment ?? null,
        muscle_group: ex.muscle_group ?? null,
        superset_group: ex.superset_group ?? null,
        notes: ex.notes ?? null,
      })
      .select("id")
      .single();

    if (exErr || !exRow) {
      throw new Error(exErr?.message ?? "Failed to save exercise");
    }

    const setRows = ex.sets.map((s, j) => ({
      user_id: userId,
      workout_exercise_id: exRow.id,
      position: j,
      set_type: s.set_type,
      // Warm-up sets NEVER count as hard sets by default
      is_hard_set: s.set_type === "warmup" ? false : s.is_hard_set,
      reps: s.reps,
      load_kg: s.load_kg,
      is_bodyweight: s.is_bodyweight,
      is_assisted: s.is_assisted,
      rpe: s.rpe ?? null,
      rir: s.rir ?? null,
      rest_s: s.rest_s ?? null,
      notes: s.notes ?? null,
    }));

    const { error: setErr } = await supabase.from("workout_sets").insert(setRows);
    if (setErr) throw new Error(setErr.message);
  }
}

export async function POST(request: Request) {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = workoutLogSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid workout data" },
      { status: 400 }
    );
  }

  const { exercises, ...header } = parsed.data;

  const { data: workout, error: wErr } = await auth.supabase
    .from("workout_logs")
    .insert({
      user_id: auth.user.id,
      date: header.date,
      workout_type: header.workout_type,
      title: header.title ?? null,
      duration_s: header.duration_s ?? null,
      template_id: header.template_id ?? null,
      status: header.status,
      notes: header.notes ?? null,
    })
    .select()
    .single();

  if (wErr || !workout) {
    return NextResponse.json({ error: wErr?.message ?? "Failed to create workout" }, { status: 500 });
  }

  try {
    await insertExercisesAndSets(auth.supabase, auth.user.id, workout.id, exercises);
  } catch (err) {
    await auth.supabase.from("workout_logs").delete().eq("id", workout.id);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save exercises" },
      { status: 500 }
    );
  }

  return NextResponse.json({ data: workout }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : null;
  if (!id) return NextResponse.json({ error: "Missing workout id" }, { status: 400 });

  const parsed = workoutLogSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid workout data" },
      { status: 400 }
    );
  }

  const { data: existing } = await auth.supabase
    .from("workout_logs")
    .select("version")
    .eq("id", id)
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (!existing) return NextResponse.json({ error: "Workout not found" }, { status: 404 });

  const { exercises, ...header } = parsed.data;
  const { data: workout, error: uErr } = await auth.supabase
    .from("workout_logs")
    .update({
      date: header.date,
      workout_type: header.workout_type,
      title: header.title ?? null,
      duration_s: header.duration_s ?? null,
      status: header.status,
      notes: header.notes ?? null,
      version: existing.version + 1,
    })
    .eq("id", id)
    .eq("user_id", auth.user.id)
    .select()
    .single();

  if (uErr || !workout) {
    return NextResponse.json({ error: uErr?.message ?? "Failed to update workout" }, { status: 500 });
  }

  await auth.supabase
    .from("workout_exercises")
    .delete()
    .eq("workout_id", id)
    .eq("user_id", auth.user.id);

  try {
    await insertExercisesAndSets(auth.supabase, auth.user.id, id, exercises);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save updated exercises" },
      { status: 500 }
    );
  }

  return NextResponse.json({ data: workout });
}

export async function DELETE(request: Request) {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const { error } = await auth.supabase
    .from("workout_logs")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ deleted: true });
}
