import { NextResponse } from "next/server";
import { requireOwnerApi } from "@/lib/supabase/api-auth";
import { parseStepsCsv, parseRunsCsv } from "@/lib/domain/csv";
import { parseHevyCsv, parseStravaActivitiesCsv } from "@/lib/domain/importers";

export async function POST(request: Request) {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const dataset = body?.dataset as "steps" | "runs" | "hevy" | "strava" | undefined;
  const csvText = typeof body?.csv === "string" ? body.csv : "";
  const mode = (body?.mode as "preview" | "commit" | undefined) ?? "preview";
  const overwriteConflicts = Boolean(body?.overwriteConflicts);
  const fileName = typeof body?.fileName === "string" ? body.fileName.slice(0, 120) : "import.csv";

  if (!dataset || !csvText) {
    return NextResponse.json(
      { error: "Provide dataset ('steps', 'runs', 'hevy', or 'strava') and csv text." },
      { status: 400 }
    );
  }

  const { supabase, user } = auth;

  if (dataset === "steps") {
    const parsed = parseStepsCsv(csvText);
    const valid = parsed.filter((r) => !r.error);
    const errors = parsed.filter((r) => r.error);

    const dates = valid.map((r) => r.date);
    const { data: existingRows } = dates.length
      ? await supabase
          .from("step_logs")
          .select("id,date,steps,source")
          .eq("user_id", user.id)
          .eq("source", "manual")
          .in("date", dates)
      : { data: [] };

    const existingMap = new Map((existingRows ?? []).map((r) => [r.date, r]));
    const conflicts = valid
      .filter((r) => existingMap.has(r.date))
      .map((r) => ({
        date: r.date,
        existingSteps: existingMap.get(r.date)!.steps,
        incomingSteps: r.steps,
      }));

    if (mode === "preview") {
      return NextResponse.json({
        totalRows: parsed.length,
        validRows: valid.length,
        errorRows: errors,
        conflicts,
        newCount: valid.length - conflicts.length,
      });
    }

    let inserted = 0;
    let updated = 0;
    let skipped = 0;

    for (const r of valid) {
      const existing = existingMap.get(r.date);
      if (existing) {
        if (!overwriteConflicts) {
          skipped++;
          continue;
        }
        await supabase
          .from("step_logs")
          .update({ steps: r.steps, notes: r.notes })
          .eq("id", existing.id)
          .eq("user_id", user.id);
        updated++;
      } else {
        const { error } = await supabase.from("step_logs").insert({
          user_id: user.id,
          date: r.date,
          steps: r.steps,
          source: "manual",
          notes: r.notes,
        });
        if (!error) inserted++;
        else skipped++;
      }
    }

    await supabase.from("import_records").insert({
      user_id: user.id,
      source: "csv_import",
      dataset: "steps",
      file_name: fileName,
      row_count: parsed.length,
      inserted_count: inserted,
      updated_count: updated,
      skipped_count: skipped,
      summary: { errorCount: errors.length, overwriteConflicts },
    });

    return NextResponse.json({ inserted, updated, skipped, errorCount: errors.length });
  }

  if (dataset === "runs") {
    const parsed = parseRunsCsv(csvText);
    const valid = parsed.filter((r) => !r.error);
    const errors = parsed.filter((r) => r.error);

    const extIds = valid.map((r) => r.external_id).filter((x): x is string => Boolean(x));
    const { data: existingExt } = extIds.length
      ? await supabase
          .from("run_logs")
          .select("id,external_id,date,distance_m")
          .eq("user_id", user.id)
          .eq("source", "imported")
          .in("external_id", extIds)
      : { data: [] };

    const existingExtSet = new Set((existingExt ?? []).map((r) => r.external_id));
    const duplicates = valid.filter((r) => r.external_id && existingExtSet.has(r.external_id));

    if (mode === "preview") {
      return NextResponse.json({
        totalRows: parsed.length,
        validRows: valid.length,
        errorRows: errors,
        conflicts: duplicates.map((d) => ({
          date: d.date,
          external_id: d.external_id,
          distance_km: (d.distance_m / 1000).toFixed(2),
        })),
        newCount: valid.length - duplicates.length,
      });
    }

    let inserted = 0;
    let skipped = 0;
    for (const r of valid) {
      if (r.external_id && existingExtSet.has(r.external_id)) {
        skipped++;
        continue;
      }
      const { error } = await supabase.from("run_logs").insert({
        user_id: user.id,
        date: r.date,
        run_type: r.run_type,
        distance_m: r.distance_m,
        elapsed_time_s: r.elapsed_time_s,
        source: "imported",
        external_id: r.external_id,
        notes: r.notes,
      });
      if (!error) inserted++;
      else skipped++;
    }

    await supabase.from("import_records").insert({
      user_id: user.id,
      source: "csv_import",
      dataset: "runs",
      file_name: fileName,
      row_count: parsed.length,
      inserted_count: inserted,
      updated_count: 0,
      skipped_count: skipped,
      summary: { errorCount: errors.length },
    });

    return NextResponse.json({ inserted, updated: 0, skipped, errorCount: errors.length });
  }

  if (dataset === "strava") {
    const parsed = parseStravaActivitiesCsv(csvText);
    const extIds = parsed.runs.map((r) => r.external_id);
    const { data: existingExt } = extIds.length
      ? await supabase
          .from("run_logs")
          .select("external_id")
          .eq("user_id", user.id)
          .eq("source", "imported")
          .in("external_id", extIds)
      : { data: [] };

    const existingExtSet = new Set((existingExt ?? []).map((r) => r.external_id));
    const duplicates = parsed.runs.filter((r) => existingExtSet.has(r.external_id));

    if (mode === "preview") {
      return NextResponse.json({
        totalRows: parsed.runs.length + parsed.errors.length,
        validRows: parsed.runs.length,
        errorRows: parsed.errors,
        conflicts: duplicates.map((d) => ({
          date: d.date,
          external_id: d.external_id,
          distance_km: (d.distance_m / 1000).toFixed(2),
        })),
        newCount: parsed.runs.length - duplicates.length,
        note:
          parsed.skippedNonRuns > 0
            ? `Skipped ${parsed.skippedNonRuns} non-running Strava activit${parsed.skippedNonRuns === 1 ? "y" : "ies"}.`
            : undefined,
      });
    }

    let inserted = 0;
    let skipped = 0;
    for (const r of parsed.runs) {
      if (existingExtSet.has(r.external_id)) {
        skipped++;
        continue;
      }
      const { error } = await supabase.from("run_logs").insert({
        user_id: user.id,
        date: r.date,
        run_type: r.run_type,
        is_optional: false,
        is_planned: false,
        distance_m: r.distance_m,
        elapsed_time_s: r.elapsed_time_s,
        moving_time_s: r.moving_time_s,
        avg_hr: r.avg_hr,
        max_hr: r.max_hr,
        elevation_gain_m: r.elevation_gain_m,
        shoes: r.shoes,
        is_race: r.run_type === "race",
        is_pb: false, // Never infer official PBs from imports
        source: "imported",
        external_id: r.external_id,
        notes: r.notes,
      });
      if (!error) inserted++;
      else skipped++;
    }

    await supabase.from("import_records").insert({
      user_id: user.id,
      source: "strava_csv",
      dataset: "strava_runs",
      file_name: fileName,
      row_count: parsed.runs.length + parsed.errors.length,
      inserted_count: inserted,
      updated_count: 0,
      skipped_count: skipped,
      summary: { errorCount: parsed.errors.length, skippedNonRuns: parsed.skippedNonRuns },
    });

    return NextResponse.json({ inserted, updated: 0, skipped, errorCount: parsed.errors.length });
  }

  if (dataset === "hevy") {
    const parsed = parseHevyCsv(csvText);
    const extIds = parsed.workouts.map((w) => w.external_id);
    const { data: existingExt } = extIds.length
      ? await supabase
          .from("workout_logs")
          .select("external_id")
          .eq("user_id", user.id)
          .eq("source", "hevy_csv")
          .in("external_id", extIds)
      : { data: [] };

    const existingExtSet = new Set((existingExt ?? []).map((r) => r.external_id));
    const duplicates = parsed.workouts.filter((w) => existingExtSet.has(w.external_id));

    if (mode === "preview") {
      return NextResponse.json({
        totalRows: parsed.workouts.length + parsed.errors.length,
        validRows: parsed.workouts.length,
        errorRows: parsed.errors,
        conflicts: duplicates.map((d) => ({
          date: d.date,
          external_id: d.external_id,
        })),
        newCount: parsed.workouts.length - duplicates.length,
        note: `Detected ${parsed.unitDetected} weights${
          parsed.skippedNonRepSets > 0
            ? ` · skipped ${parsed.skippedNonRepSets} non-rep row(s)`
            : ""
        }.`,
      });
    }

    let inserted = 0;
    let skipped = 0;
    for (const w of parsed.workouts) {
      if (existingExtSet.has(w.external_id)) {
        skipped++;
        continue;
      }

      const { data: workoutRow, error: wErr } = await supabase
        .from("workout_logs")
        .insert({
          user_id: user.id,
          date: w.date,
          started_at: w.started_at,
          workout_type: w.workout_type,
          title: w.title,
          duration_s: w.duration_s,
          status: "completed",
          notes: w.notes,
          source: "hevy_csv",
          external_id: w.external_id,
        })
        .select("id")
        .single();

      if (wErr || !workoutRow) {
        skipped++;
        continue;
      }

      try {
        for (let i = 0; i < w.exercises.length; i++) {
          const ex = w.exercises[i]!;
          const { data: exRow, error: exErr } = await supabase
            .from("workout_exercises")
            .insert({
              user_id: user.id,
              workout_id: workoutRow.id,
              position: i,
              exercise_name: ex.exercise_name,
              superset_group: ex.superset_group,
              notes: ex.notes,
            })
            .select("id")
            .single();

          if (exErr || !exRow) throw new Error(exErr?.message ?? "Failed to insert exercise");

          const { error: setErr } = await supabase.from("workout_sets").insert(
            ex.sets.map((s, j) => ({
              user_id: user.id,
              workout_exercise_id: exRow.id,
              position: j,
              set_type: s.set_type,
              is_hard_set: s.set_type === "warmup" ? false : s.is_hard_set,
              reps: s.reps,
              load_kg: s.load_kg,
              is_bodyweight: s.is_bodyweight,
              is_assisted: s.is_assisted,
              rpe: s.rpe,
            }))
          );
          if (setErr) throw new Error(setErr.message);
        }
        inserted++;
      } catch {
        await supabase.from("workout_logs").delete().eq("id", workoutRow.id);
        skipped++;
      }
    }

    await supabase.from("import_records").insert({
      user_id: user.id,
      source: "hevy_csv",
      dataset: "hevy_workouts",
      file_name: fileName,
      row_count: parsed.workouts.length + parsed.errors.length,
      inserted_count: inserted,
      updated_count: 0,
      skipped_count: skipped,
      summary: { errorCount: parsed.errors.length, unitDetected: parsed.unitDetected },
    });

    return NextResponse.json({ inserted, updated: 0, skipped, errorCount: parsed.errors.length });
  }

  return NextResponse.json({ error: "Unsupported dataset" }, { status: 400 });
}
