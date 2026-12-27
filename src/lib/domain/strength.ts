// Domain calculations for Strength Training.
// Separates estimated 1RM (Epley formula) from verified tested 1RM.
// Warm-up sets are excluded from hard-set counts by default.

export type WeightUnit = "kg" | "lb";
export const KG_TO_LB = 2.2046226218;

export interface StrengthSetInput {
  set_type: "warmup" | "working" | "drop" | "failure";
  is_hard_set: boolean;
  reps: number;
  load_kg: number;
  is_bodyweight: boolean;
  is_assisted: boolean;
  rpe?: number | null;
  rir?: number | null;
}

export interface StrengthExerciseHistoryEntry {
  date: string;
  workoutId: string;
  exerciseName: string;
  muscleGroup?: string | null;
  sets: StrengthSetInput[];
}

export function kgToDisplayWeight(kg: number, unit: WeightUnit = "kg"): number {
  return unit === "lb" ? kg * KG_TO_LB : kg;
}

export function formatWeight(kg: number | null | undefined, unit: WeightUnit = "kg", decimals = 1): string {
  if (kg == null || !Number.isFinite(kg)) return "—";
  const val = kgToDisplayWeight(kg, unit);
  return `${Number.isInteger(val) ? val : val.toFixed(decimals)} ${unit}`;
}

/**
 * Epley estimated 1RM formula: 1RM = load * (1 + reps / 30).
 * Valid for working sets with positive load and reps between 1 and 15.
 * Note: For reps === 1, returns exact load (still tagged as estimate when derived from a set log).
 * Rounded to nearest 0.5 kg to avoid false precision.
 */
export function estimateOneRepMaxEpley(
  loadKg: number,
  reps: number,
  options: { roundToHalfKg?: boolean } = { roundToHalfKg: true }
): number | null {
  if (loadKg <= 0 || !Number.isInteger(reps) || reps <= 0 || reps > 15) {
    return null;
  }
  const raw = reps === 1 ? loadKg : loadKg * (1 + reps / 30);
  if (options.roundToHalfKg === false) return raw;
  return Math.round(raw * 2) / 2;
}

/**
 * Counts hard sets for a collection of sets.
 * Warm-up sets are NEVER counted as hard sets unless explicitly flagged is_hard_set AND not warmup.
 */
export function countHardSets(sets: StrengthSetInput[]): number {
  return sets.filter((s) => s.set_type !== "warmup" && s.is_hard_set).length;
}

/**
 * Computes loaded volume (reps * load_kg) for non-bodyweight, non-assisted working sets.
 * Keeps bodyweight reps separate so volume is never misleading.
 */
export function calculateVolume(sets: StrengthSetInput[]): {
  loadedVolumeKg: number;
  bodyweightReps: number;
  hardSets: number;
  totalSets: number;
} {
  let loadedVolumeKg = 0;
  let bodyweightReps = 0;
  let hardSets = 0;

  for (const s of sets) {
    if (s.set_type !== "warmup" && s.is_hard_set) hardSets++;
    if (s.set_type === "warmup") continue;
    if (s.is_bodyweight) {
      bodyweightReps += s.reps;
    } else if (!s.is_assisted && s.load_kg > 0) {
      loadedVolumeKg += s.reps * s.load_kg;
    }
  }

  return {
    loadedVolumeKg: Math.round(loadedVolumeKg * 100) / 100,
    bodyweightReps,
    hardSets,
    totalSets: sets.length,
  };
}

export function summarizeHardSetsByMuscleGroup(
  exercises: { muscle_group?: string | null; sets: StrengthSetInput[] }[]
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const ex of exercises) {
    const group = (ex.muscle_group ?? "").trim() || "Unassigned";
    const hard = countHardSets(ex.sets);
    if (hard === 0) continue;
    counts[group] = (counts[group] ?? 0) + hard;
  }
  return counts;
}

export interface MainLiftTargetEvaluation {
  liftKey: "bench" | "squat" | "deadlift";
  label: string;
  targetKg: number;
  tested1rmKg: number | null;
  tested1rmDate: string | null;
  estimated1rmKg: number | null;
  estimated1rmDate: string | null;
  estimated1rmBasis: string | null;
  gapToTargetKg: number | null; // based ONLY on verified tested 1RM
  percentOfTarget: number | null; // based ONLY on verified tested 1RM
  isAchievedVerified: boolean;
}

export const MAIN_LIFT_TARGETS = [
  { liftKey: "bench" as const, label: "Bench Press", targetKg: 80, aliases: ["bench", "bench press", "barbell bench press", "flat bench"] },
  { liftKey: "squat" as const, label: "Squat", targetKg: 100, aliases: ["squat", "back squat", "barbell squat", "barbell back squat"] },
  { liftKey: "deadlift" as const, label: "Deadlift", targetKg: 130, aliases: ["deadlift", "conventional deadlift", "sumo deadlift", "barbell deadlift"] },
];

export function matchesMainLift(exerciseName: string, liftKey: "bench" | "squat" | "deadlift"): boolean {
  const normalized = exerciseName.trim().toLowerCase();
  const def = MAIN_LIFT_TARGETS.find((l) => l.liftKey === liftKey);
  if (!def) return false;
  return def.aliases.some((a) => normalized === a);
}

/**
 * Evaluates a main lift against its target, strictly separating
 * verified tested 1RM from Epley estimated 1RM.
 */
export function evaluateMainLiftTarget(
  liftKey: "bench" | "squat" | "deadlift",
  targetKg: number,
  testedPrs: { lift_key: string; load_kg: number; reps: number; is_tested_1rm: boolean; date: string }[],
  history: StrengthExerciseHistoryEntry[]
): MainLiftTargetEvaluation {
  const def = MAIN_LIFT_TARGETS.find((l) => l.liftKey === liftKey)!;

  let tested1rmKg: number | null = null;
  let tested1rmDate: string | null = null;
  for (const pr of testedPrs) {
    if (pr.lift_key !== liftKey || !pr.is_tested_1rm || pr.reps !== 1) continue;
    if (tested1rmKg === null || pr.load_kg > tested1rmKg) {
      tested1rmKg = pr.load_kg;
      tested1rmDate = pr.date;
    }
  }

  let estimated1rmKg: number | null = null;
  let estimated1rmDate: string | null = null;
  let estimated1rmBasis: string | null = null;

  for (const entry of history) {
    if (!matchesMainLift(entry.exerciseName, liftKey)) continue;
    for (const s of entry.sets) {
      if (s.set_type === "warmup" || s.is_bodyweight || s.is_assisted) continue;
      const est = estimateOneRepMaxEpley(s.load_kg, s.reps);
      if (est !== null && (estimated1rmKg === null || est > estimated1rmKg)) {
        estimated1rmKg = est;
        estimated1rmDate = entry.date;
        estimated1rmBasis = `${s.load_kg} kg × ${s.reps}`;
      }
    }
  }

  const gapToTargetKg =
    tested1rmKg !== null ? Math.round((targetKg - tested1rmKg) * 10) / 10 : null;
  const percentOfTarget =
    tested1rmKg !== null && targetKg > 0 ? Math.min(100, (tested1rmKg / targetKg) * 100) : null;

  return {
    liftKey,
    label: def.label,
    targetKg,
    tested1rmKg,
    tested1rmDate,
    estimated1rmKg,
    estimated1rmDate,
    estimated1rmBasis,
    gapToTargetKg,
    percentOfTarget,
    isAchievedVerified: tested1rmKg !== null && tested1rmKg >= targetKg,
  };
}

/**
 * Returns exercise history sorted chronologically ascending (oldest -> newest)
 * or descending as requested.
 */
export function sortExerciseHistory(
  entries: StrengthExerciseHistoryEntry[],
  order: "asc" | "desc" = "desc"
): StrengthExerciseHistoryEntry[] {
  return [...entries].sort((a, b) =>
    order === "asc" ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)
  );
}
