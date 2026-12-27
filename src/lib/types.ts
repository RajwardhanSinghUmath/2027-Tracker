// Shared client/server domain types matching Supabase schema.

export interface ChecklistItemConfig {
  id: string;
  label: string;
  enabled: boolean;
  optional: boolean;
}

export interface UserSettings {
  id: string;
  user_id: string;
  timezone: string;
  active_goal_year: number;
  distance_unit: "km" | "mi";
  weight_unit: "kg" | "lb";
  daily_step_target: number;
  theme: "light" | "dark" | "system";
  daily_checklist_config: ChecklistItemConfig[];
  in_app_reminders: {
    stepsReminderEnabled: boolean;
    weeklyReviewReminderEnabled: boolean;
    plannedSessionReminderEnabled: boolean;
  };
  initialized_at: string | null;
}

export interface GoalRow {
  id: string;
  goal_year: number;
  category: string;
  key: string;
  title: string;
  description: string | null;
  target_numeric: number | null;
  target_unit: string | null;
  comparison: string | null;
  priority: number;
  status: string;
  achieved_at: string | null;
  completion_proof: string | null;
  notes: string | null;
}

export interface WeeklyScheduleSlot {
  id: string;
  day_of_week: number;
  is_rest_day: boolean;
  lift_type: "push" | "pull" | "legs" | "upper" | "lower" | "full_body" | "custom" | null;
  lift_label: string | null;
  run_type:
    | "easy"
    | "long"
    | "threshold"
    | "intervals"
    | "tempo"
    | "recovery"
    | "race"
    | "time_trial"
    | "other"
    | null;
  run_is_optional: boolean;
  planned_run_distance_m: number | null;
  planned_run_duration_s: number | null;
  notes: string | null;
}

export interface ScheduleException {
  id: string;
  date: string;
  exception_type: "deload" | "rest" | "travel" | "illness" | "injury" | "other";
  notes: string | null;
}

export interface DailyLogRow {
  id: string;
  date: string;
  planned_lift_status: "pending" | "completed" | "skipped" | "rest" | "not_scheduled";
  planned_run_status: "pending" | "completed" | "skipped" | "rest" | "not_scheduled";
  linked_workout_id: string | null;
  linked_run_id: string | null;
  energy: number | null;
  mood: number | null;
  sleep_minutes: number | null;
  soreness: number | null;
  calories: number | null;
  protein_g: number | null;
  reflection: string | null;
  checklist_state: Record<string, string>;
  version: number;
  updated_at: string;
}

export interface StepLogRow {
  id: string;
  date: string;
  steps: number;
  source: string;
  external_id: string | null;
  notes: string | null;
  version: number;
  updated_at: string;
}

export interface BodyMeasurementRow {
  id: string;
  date: string;
  measured_at: string | null;
  weight_kg: number | null;
  waist_cm: number | null;
  chest_cm: number | null;
  arm_relaxed_cm: number | null;
  arm_flexed_cm: number | null;
  thigh_cm: number | null;
  calf_cm: number | null;
  neck_cm: number | null;
  body_fat_pct: number | null;
  body_fat_method: string | null;
  notes: string | null;
  version: number;
  updated_at: string;
}

export interface WorkoutSetRow {
  id: string;
  workout_exercise_id: string;
  position: number;
  set_type: "warmup" | "working" | "drop" | "failure";
  is_hard_set: boolean;
  reps: number;
  load_kg: number;
  is_bodyweight: boolean;
  is_assisted: boolean;
  rpe: number | null;
  rir: number | null;
  rest_s: number | null;
  notes: string | null;
}

export interface WorkoutExerciseRow {
  id: string;
  workout_id: string;
  position: number;
  exercise_name: string;
  equipment: string | null;
  muscle_group: string | null;
  superset_group: string | null;
  notes: string | null;
  workout_sets?: WorkoutSetRow[];
}

export interface WorkoutLogRow {
  id: string;
  date: string;
  started_at: string | null;
  workout_type: "push" | "pull" | "legs" | "upper" | "lower" | "full_body" | "custom";
  title: string | null;
  duration_s: number | null;
  template_id: string | null;
  status: "in_progress" | "completed";
  notes: string | null;
  version: number;
  updated_at: string;
  workout_exercises?: WorkoutExerciseRow[];
}

export interface WorkoutTemplateRow {
  id: string;
  name: string;
  workout_type: "push" | "pull" | "legs" | "upper" | "lower" | "full_body" | "custom";
  notes: string | null;
  exercises: {
    exercise_name: string;
    equipment?: string | null;
    muscle_group?: string | null;
    superset_group?: string | null;
    sets: {
      set_type: "warmup" | "working" | "drop" | "failure";
      is_hard_set: boolean;
      reps: number;
      load_kg: number;
      is_bodyweight: boolean;
      is_assisted: boolean;
    }[];
  }[];
}

export interface TestedPrRow {
  id: string;
  date: string;
  lift_key: "bench" | "squat" | "deadlift" | "ohp" | "custom";
  exercise_name: string;
  load_kg: number;
  reps: number;
  is_tested_1rm: boolean;
  proof_url: string | null;
  notes: string | null;
}

export interface RunLogRow {
  id: string;
  date: string;
  run_type:
    | "easy"
    | "long"
    | "threshold"
    | "intervals"
    | "tempo"
    | "recovery"
    | "race"
    | "time_trial"
    | "other";
  is_optional: boolean;
  is_planned: boolean;
  distance_m: number;
  elapsed_time_s: number;
  moving_time_s: number | null;
  pace_input_mode: "derived" | "manual_pace";
  manual_pace_s_per_km: number | null;
  avg_hr: number | null;
  max_hr: number | null;
  elevation_gain_m: number | null;
  cadence_spm: number | null;
  rpe: number | null;
  surface: string | null;
  shoes: string | null;
  route: string | null;
  weather: string | null;
  is_race: boolean;
  is_pb: boolean;
  pb_distance_key: string | null;
  pb_custom_label: string | null;
  interval_structure: { label: string; detail: string }[] | null;
  splits: { split: number; distance_m: number; time_s: number }[] | null;
  external_url: string | null;
  source: "manual" | "imported" | "other";
  external_id: string | null;
  notes: string | null;
  version: number;
  updated_at: string;
}

export interface CareerGoalRow {
  id: string;
  goal_year: number;
  title: string;
  description: string | null;
  category: string;
  target_date: string | null;
  status: string;
  priority: "high" | "medium" | "low";
  is_aspiration: boolean;
  completed_at: string | null;
  notes: string | null;
}

export interface CareerTaskRow {
  id: string;
  goal_id: string | null;
  parent_task_id: string | null;
  title: string;
  description: string | null;
  category: string;
  priority: "high" | "medium" | "low";
  due_date: string | null;
  status: "not_started" | "in_progress" | "blocked" | "completed" | "dropped";
  estimated_minutes: number | null;
  actual_minutes: number | null;
  completed_at: string | null;
  notes: string | null;
}

export interface CareerSessionRow {
  id: string;
  date: string;
  started_at: string | null;
  ended_at: string | null;
  duration_s: number;
  category: string;
  topic: string;
  goal_id: string | null;
  task_id: string | null;
  outcome: string | null;
  notes: string | null;
}

export interface TripRow {
  id: string;
  goal_year: number;
  title: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  participants: string | null;
  estimated_cost: number | null;
  actual_cost: number | null;
  currency: string;
  status: "idea" | "planned" | "booked" | "completed" | "cancelled";
  links: { label: string; url: string }[];
  notes: string | null;
}

export interface SwimmingMilestoneRow {
  id: string;
  goal_year: number;
  position: number;
  title: string;
  description: string | null;
  status: "not_started" | "in_progress" | "completed" | "paused" | "not_feasible";
  achieved_date: string | null;
  evidence_notes: string | null;
  is_final_goal: boolean;
}

export interface SwimmingStatusRow {
  id: string;
  goal_year: number;
  status: "active" | "paused" | "not_feasible" | "completed";
  completed_at: string | null;
  notes: string | null;
}

export interface FocusTimerRow {
  id: string;
  category: string;
  topic: string;
  goal_id: string | null;
  task_id: string | null;
  is_running: boolean;
  started_at: string | null;
  accumulated_s: number;
}
