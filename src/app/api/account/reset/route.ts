import { NextResponse } from "next/server";
import { requireOwnerApi } from "@/lib/supabase/api-auth";

export async function DELETE(request: Request) {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  if (body?.confirm !== "DELETE ALL MY DATA") {
    return NextResponse.json(
      { error: 'Please type "DELETE ALL MY DATA" exactly to confirm.' },
      { status: 400 }
    );
  }

  const { supabase, user } = auth;
  const userTables = [
    "import_records",
    "weekly_reviews",
    "monthly_reviews",
    "swimming_milestones",
    "swimming_status",
    "trips",
    "focus_timers",
    "assessment_logs",
    "application_logs",
    "contest_logs",
    "dsa_logs",
    "career_sessions",
    "career_tasks",
    "career_goals",
    "progress_photos",
    "body_measurements",
    "daily_logs",
    "step_logs",
    "race_goal_proofs",
    "run_logs",
    "tested_prs",
    "workout_logs",
    "workout_templates",
    "schedule_exceptions",
    "weekly_schedule_slots",
    "goals",
    "goal_years",
  ];

  // Clean up private progress photo blobs first
  const { data: photos } = await supabase
    .from("progress_photos")
    .select("storage_path")
    .eq("user_id", user.id);
  if (photos && photos.length > 0) {
    await supabase.storage
      .from("progress-photos")
      .remove(photos.map((p) => p.storage_path));
  }

  for (const tbl of userTables) {
    await supabase.from(tbl).delete().eq("user_id", user.id);
  }

  // Re-initialize empty default 2027 goals/schedule so user starts cleanly
  await supabase.from("user_settings").delete().eq("user_id", user.id);
  await supabase.rpc("seed_user_defaults", { p_year: 2027 });

  return NextResponse.json({ deleted: true });
}
