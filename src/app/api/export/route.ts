import { NextResponse } from "next/server";
import { requireOwnerApi } from "@/lib/supabase/api-auth";
import { buildCsv } from "@/lib/domain/csv";
import { formatDuration } from "@/lib/dates";
import { formatPace } from "@/lib/domain/running";

export async function GET(request: Request) {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format") ?? "json";
  const dataset = searchParams.get("dataset") ?? "all";
  const { supabase, user } = auth;

  if (format === "csv") {
    if (dataset === "steps") {
      const { data } = await supabase
        .from("step_logs")
        .select("date,steps,source,notes")
        .eq("user_id", user.id)
        .order("date", { ascending: true });
      const csv = buildCsv(
        ["date", "steps", "source", "notes"],
        (data ?? []).map((r) => [r.date, r.steps, r.source, r.notes])
      );
      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="tracker-steps.csv"',
        },
      });
    }

    if (dataset === "runs") {
      const { data } = await supabase
        .from("run_logs")
        .select("date,run_type,is_optional,is_planned,distance_m,elapsed_time_s,avg_hr,max_hr,elevation_gain_m,rpe,surface,shoes,route,is_race,is_pb,pb_distance_key,source,notes")
        .eq("user_id", user.id)
        .order("date", { ascending: true });
      const csv = buildCsv(
        ["date", "run_type", "is_optional", "is_planned", "distance_km", "duration", "elapsed_time_s", "pace_per_km", "avg_hr", "max_hr", "elevation_gain_m", "rpe", "surface", "shoes", "route", "is_race", "is_pb", "pb_distance_key", "source", "notes"],
        (data ?? []).map((r) => [
          r.date,
          r.run_type,
          r.is_optional,
          r.is_planned,
          (r.distance_m / 1000).toFixed(3),
          formatDuration(r.elapsed_time_s),
          r.elapsed_time_s,
          formatPace(r.distance_m, r.elapsed_time_s, "km"),
          r.avg_hr,
          r.max_hr,
          r.elevation_gain_m,
          r.rpe,
          r.surface,
          r.shoes,
          r.route,
          r.is_race,
          r.is_pb,
          r.pb_distance_key,
          r.source,
          r.notes,
        ])
      );
      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="tracker-runs.csv"',
        },
      });
    }

    if (dataset === "body") {
      const { data } = await supabase
        .from("body_measurements")
        .select("date,weight_kg,waist_cm,chest_cm,arm_relaxed_cm,arm_flexed_cm,thigh_cm,calf_cm,neck_cm,body_fat_pct,body_fat_method,notes")
        .eq("user_id", user.id)
        .order("date", { ascending: true });
      const csv = buildCsv(
        ["date", "weight_kg", "waist_cm", "chest_cm", "arm_relaxed_cm", "arm_flexed_cm", "thigh_cm", "calf_cm", "neck_cm", "body_fat_pct", "body_fat_method", "notes"],
        (data ?? []).map((r) => [
          r.date, r.weight_kg, r.waist_cm, r.chest_cm, r.arm_relaxed_cm, r.arm_flexed_cm, r.thigh_cm, r.calf_cm, r.neck_cm, r.body_fat_pct, r.body_fat_method, r.notes,
        ])
      );
      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="tracker-body-measurements.csv"',
        },
      });
    }

    if (dataset === "career") {
      const { data } = await supabase
        .from("career_sessions")
        .select("date,duration_s,category,topic,outcome,notes")
        .eq("user_id", user.id)
        .order("date", { ascending: true });
      const csv = buildCsv(
        ["date", "duration_minutes", "duration_s", "category", "topic", "outcome", "notes"],
        (data ?? []).map((r) => [
          r.date, Math.round((r.duration_s / 60) * 10) / 10, r.duration_s, r.category, r.topic, r.outcome, r.notes,
        ])
      );
      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="tracker-career-sessions.csv"',
        },
      });
    }

    if (dataset === "workouts") {
      const { data } = await supabase
        .from("workout_logs")
        .select("date,workout_type,title,duration_s,notes,workout_exercises(exercise_name,muscle_group,workout_sets(position,set_type,is_hard_set,reps,load_kg,is_bodyweight,is_assisted,rpe,rir))")
        .eq("user_id", user.id)
        .order("date", { ascending: true });
      const rows: unknown[][] = [];
      for (const w of data ?? []) {
        for (const ex of w.workout_exercises ?? []) {
          for (const s of ex.workout_sets ?? []) {
            rows.push([
              w.date, w.workout_type, w.title, w.duration_s, ex.exercise_name, ex.muscle_group,
              s.position + 1, s.set_type, s.is_hard_set, s.reps, s.load_kg, s.is_bodyweight, s.is_assisted, s.rpe, s.rir, w.notes,
            ]);
          }
        }
      }
      const csv = buildCsv(
        ["date", "workout_type", "title", "duration_s", "exercise_name", "muscle_group", "set_num", "set_type", "is_hard_set", "reps", "load_kg", "is_bodyweight", "is_assisted", "rpe", "rir", "workout_notes"],
        rows
      );
      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="tracker-workouts.csv"',
        },
      });
    }

    return NextResponse.json({ error: "Unknown CSV dataset" }, { status: 400 });
  }

  // Full JSON backup of all user tables
  const tableNames = [
    "user_settings",
    "goal_years",
    "goals",
    "weekly_schedule_slots",
    "schedule_exceptions",
    "daily_logs",
    "step_logs",
    "body_measurements",
    "progress_photos",
    "workout_templates",
    "workout_logs",
    "workout_exercises",
    "workout_sets",
    "tested_prs",
    "run_logs",
    "race_goal_proofs",
    "career_goals",
    "career_tasks",
    "career_sessions",
    "dsa_logs",
    "contest_logs",
    "application_logs",
    "assessment_logs",
    "trips",
    "swimming_status",
    "swimming_milestones",
    "weekly_reviews",
    "monthly_reviews",
    "import_records",
  ];

  const payload: Record<string, unknown> = {
    exportedAt: new Date().toISOString(),
    ownerEmail: user.email,
    note: "Progress photo binary files are stored in the private Supabase Storage bucket 'progress-photos' and referenced by storage_path in progress_photos.",
    tables: {},
  };

  const tablesObj: Record<string, unknown[]> = {};
  for (const tbl of tableNames) {
    const { data } = await supabase.from(tbl).select("*").eq("user_id", user.id);
    tablesObj[tbl] = data ?? [];
  }
  payload.tables = tablesObj;

  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="tracker-2027-backup-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}
