import { z } from "zod";
import { isValidDateString } from "./dates";

export const calendarDateSchema = z
  .string()
  .refine(isValidDateString, "Enter a valid date (YYYY-MM-DD)");

export const stepLogSchema = z.object({
  date: calendarDateSchema,
  steps: z.coerce
    .number()
    .int("Steps must be a whole integer")
    .min(0, "Steps cannot be negative")
    .max(250000, "Steps exceed plausible daily maximum (250,000)"),
  source: z
    .enum(["manual", "health_connect", "samsung_health", "csv_import", "other"])
    .default("manual"),
  notes: z.string().max(1000).optional().nullable(),
});

export const bodyMeasurementSchema = z.object({
  date: calendarDateSchema,
  weight_kg: z.coerce.number().positive().min(15).max(400).optional().nullable(),
  waist_cm: z.coerce.number().positive().min(25).max(250).optional().nullable(),
  chest_cm: z.coerce.number().positive().min(30).max(250).optional().nullable(),
  arm_relaxed_cm: z.coerce.number().positive().min(10).max(100).optional().nullable(),
  arm_flexed_cm: z.coerce.number().positive().min(10).max(100).optional().nullable(),
  thigh_cm: z.coerce.number().positive().min(15).max(150).optional().nullable(),
  calf_cm: z.coerce.number().positive().min(10).max(100).optional().nullable(),
  neck_cm: z.coerce.number().positive().min(15).max(100).optional().nullable(),
  body_fat_pct: z.coerce.number().min(2).max(70).optional().nullable(),
  body_fat_method: z.string().max(120).optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
});

export const runLogSchema = z.object({
  date: calendarDateSchema,
  run_type: z.enum([
    "easy",
    "long",
    "threshold",
    "intervals",
    "tempo",
    "recovery",
    "race",
    "time_trial",
    "other",
  ]),
  is_optional: z.boolean().default(false),
  is_planned: z.boolean().default(false),
  distance_m: z.coerce.number().int().min(1, "Distance must be greater than 0").max(500000),
  elapsed_time_s: z.coerce.number().int().min(1, "Duration must be greater than 0").max(604800),
  moving_time_s: z.coerce.number().int().min(1).max(604800).optional().nullable(),
  pace_input_mode: z.enum(["derived", "manual_pace"]).default("derived"),
  manual_pace_s_per_km: z.coerce.number().int().min(60).max(3600).optional().nullable(),
  avg_hr: z.coerce.number().int().min(30).max(250).optional().nullable(),
  max_hr: z.coerce.number().int().min(30).max(260).optional().nullable(),
  elevation_gain_m: z.coerce.number().int().min(0).max(20000).optional().nullable(),
  cadence_spm: z.coerce.number().int().min(80).max(260).optional().nullable(),
  rpe: z.coerce.number().min(1).max(10).optional().nullable(),
  surface: z.string().max(100).optional().nullable(),
  shoes: z.string().max(120).optional().nullable(),
  route: z.string().max(200).optional().nullable(),
  weather: z.string().max(120).optional().nullable(),
  is_race: z.boolean().default(false),
  is_pb: z.boolean().default(false),
  pb_distance_key: z
    .enum(["1k", "mile", "5k", "10k", "15k", "20k", "hm", "30k", "marathon", "custom"])
    .optional()
    .nullable(),
  pb_custom_label: z.string().max(80).optional().nullable(),
  interval_structure: z.any().optional().nullable(),
  splits: z.any().optional().nullable(),
  external_url: z.string().url().optional().or(z.literal("")).nullable(),
  source: z.enum(["manual", "imported", "other"]).default("manual"),
  external_id: z.string().max(200).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
});

export const workoutSetSchema = z.object({
  set_type: z.enum(["warmup", "working", "drop", "failure"]).default("working"),
  is_hard_set: z.boolean().default(true),
  reps: z.coerce.number().int().min(1).max(500),
  load_kg: z.coerce.number().min(0).max(1000).default(0),
  is_bodyweight: z.boolean().default(false),
  is_assisted: z.boolean().default(false),
  rpe: z.coerce.number().min(1).max(10).optional().nullable(),
  rir: z.coerce.number().int().min(0).max(15).optional().nullable(),
  rest_s: z.coerce.number().int().min(0).max(3600).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

export const workoutExerciseSchema = z.object({
  exercise_name: z.string().min(1, "Exercise name required").max(150),
  equipment: z.string().max(80).optional().nullable(),
  muscle_group: z.string().max(80).optional().nullable(),
  superset_group: z.string().max(20).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
  sets: z.array(workoutSetSchema).min(1, "Add at least one set"),
});

export const workoutLogSchema = z.object({
  date: calendarDateSchema,
  workout_type: z.enum(["push", "pull", "legs", "upper", "lower", "full_body", "custom"]),
  title: z.string().max(150).optional().nullable(),
  duration_s: z.coerce.number().int().min(1).max(28800).optional().nullable(),
  template_id: z.string().uuid().optional().nullable(),
  status: z.enum(["in_progress", "completed"]).default("completed"),
  notes: z.string().max(2000).optional().nullable(),
  exercises: z.array(workoutExerciseSchema).min(1, "Add at least one exercise"),
});

export const careerCategorySchema = z.enum([
  "dsa",
  "competitive_programming",
  "core_cs",
  "lld",
  "hld",
  "project",
  "internship",
  "job_application",
  "oa",
  "interview",
  "coursework",
  "other",
]);

export const careerGoalSchema = z.object({
  goal_year: z.coerce.number().int().min(2020).max(2100).default(2027),
  title: z.string().min(1).max(200),
  description: z.string().max(2000).optional().nullable(),
  category: careerCategorySchema.default("other"),
  target_date: calendarDateSchema.optional().nullable(),
  status: z
    .enum(["not_started", "in_progress", "blocked", "completed", "paused", "dropped"])
    .default("not_started"),
  priority: z.enum(["high", "medium", "low"]).default("high"),
  is_aspiration: z.boolean().default(false),
  notes: z.string().max(2000).optional().nullable(),
});

export const careerTaskSchema = z.object({
  goal_id: z.string().uuid().optional().nullable(),
  parent_task_id: z.string().uuid().optional().nullable(),
  title: z.string().min(1).max(200),
  description: z.string().max(2000).optional().nullable(),
  category: careerCategorySchema.default("other"),
  priority: z.enum(["high", "medium", "low"]).default("medium"),
  due_date: calendarDateSchema.optional().nullable(),
  status: z
    .enum(["not_started", "in_progress", "blocked", "completed", "dropped"])
    .default("not_started"),
  estimated_minutes: z.coerce.number().int().min(1).max(10000).optional().nullable(),
  actual_minutes: z.coerce.number().int().min(0).max(10000).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
});

export const careerSessionSchema = z.object({
  date: calendarDateSchema,
  duration_s: z.coerce.number().int().min(60, "Duration must be at least 1 minute").max(86400),
  category: careerCategorySchema.default("dsa"),
  topic: z.string().min(1).max(200),
  goal_id: z.string().uuid().optional().nullable(),
  task_id: z.string().uuid().optional().nullable(),
  outcome: z.string().max(500).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
});

export const tripSchema = z.object({
  goal_year: z.coerce.number().int().min(2020).max(2100).default(2027),
  title: z.string().min(1).max(200),
  destination: z.string().max(200).optional().nullable(),
  start_date: calendarDateSchema.optional().nullable(),
  end_date: calendarDateSchema.optional().nullable(),
  participants: z.string().max(500).optional().nullable(),
  estimated_cost: z.coerce.number().min(0).optional().nullable(),
  actual_cost: z.coerce.number().min(0).optional().nullable(),
  currency: z.string().max(10).default("INR"),
  status: z.enum(["idea", "planned", "booked", "completed", "cancelled"]).default("idea"),
  notes: z.string().max(2000).optional().nullable(),
});
