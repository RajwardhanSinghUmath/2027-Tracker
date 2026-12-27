// Domain calculations for Running & Endurance.
// Canonical storage: distance_m (integer meters), elapsed_time_s (integer seconds).

import { daysBetweenInclusive, formatDuration, getYearBounds, isDateInYear } from "../dates";

export type RunType =
  | "easy"
  | "long"
  | "threshold"
  | "intervals"
  | "tempo"
  | "recovery"
  | "race"
  | "time_trial"
  | "other";

export type DistanceUnit = "km" | "mi";

export const METERS_PER_KM = 1000;
export const METERS_PER_MILE = 1609.344;

export interface RunRecord {
  id?: string;
  date: string;
  run_type: RunType;
  is_optional: boolean;
  is_planned: boolean;
  distance_m: number;
  elapsed_time_s: number;
  moving_time_s?: number | null;
  pace_input_mode?: "derived" | "manual_pace";
  manual_pace_s_per_km?: number | null;
  is_race?: boolean;
  is_pb?: boolean;
  pb_distance_key?: string | null;
  pb_custom_label?: string | null;
  source?: string;
  external_id?: string | null;
  notes?: string | null;
}

export const RACE_TARGETS = [
  { key: "5k", label: "5K", distanceM: 5000, targetTimeS: 25 * 60, displayTarget: "25:00", subLabel: "Sub-25:00" },
  { key: "10k", label: "10K", distanceM: 10000, targetTimeS: 60 * 60, displayTarget: "60:00", subLabel: "Sub-60:00" },
  { key: "hm", label: "Half Marathon", distanceM: 21097, targetTimeS: 2 * 3600, displayTarget: "2:00:00", subLabel: "Sub-2:00:00" },
  { key: "marathon", label: "Marathon", distanceM: 42195, targetTimeS: 5 * 3600, displayTarget: "5:00:00", subLabel: "Sub-5:00:00" },
] as const;

export type RaceGoalKey = (typeof RACE_TARGETS)[number]["key"];

export const PB_DISTANCE_OPTIONS = [
  { key: "1k", label: "1K", distanceM: 1000 },
  { key: "mile", label: "1 Mile", distanceM: 1609 },
  { key: "5k", label: "5K", distanceM: 5000 },
  { key: "10k", label: "10K", distanceM: 10000 },
  { key: "15k", label: "15K", distanceM: 15000 },
  { key: "20k", label: "20K", distanceM: 20000 },
  { key: "hm", label: "Half Marathon", distanceM: 21097 },
  { key: "30k", label: "30K", distanceM: 30000 },
  { key: "marathon", label: "Marathon", distanceM: 42195 },
  { key: "custom", label: "Custom", distanceM: 0 },
] as const;

export function metersToDisplayDistance(distanceM: number, unit: DistanceUnit = "km"): number {
  return unit === "mi" ? distanceM / METERS_PER_MILE : distanceM / METERS_PER_KM;
}

export function displayDistanceToMeters(value: number, unit: DistanceUnit = "km"): number {
  const meters = unit === "mi" ? value * METERS_PER_MILE : value * METERS_PER_KM;
  return Math.round(meters);
}

export function formatDistance(distanceM: number, unit: DistanceUnit = "km", decimals = 2): string {
  const val = metersToDisplayDistance(distanceM, unit);
  return `${val.toFixed(decimals)} ${unit}`;
}

/**
 * Calculates pace in seconds per unit (km or mi).
 * Returns null if distance or duration is not positive.
 */
export function calculatePaceSecondsPerUnit(
  distanceM: number,
  durationS: number,
  unit: DistanceUnit = "km"
): number | null {
  if (distanceM <= 0 || durationS <= 0) return null;
  const units = metersToDisplayDistance(distanceM, unit);
  return durationS / units;
}

export function formatPace(
  distanceM: number,
  durationS: number,
  unit: DistanceUnit = "km"
): string {
  const paceS = calculatePaceSecondsPerUnit(distanceM, durationS, unit);
  if (paceS === null) return "—";
  const rounded = Math.round(paceS);
  const m = Math.floor(rounded / 60);
  const s = rounded % 60;
  return `${m}:${String(s).padStart(2, "0")} /${unit}`;
}

export function formatPaceSeconds(paceSPerKm: number, unit: DistanceUnit = "km"): string {
  if (!Number.isFinite(paceSPerKm) || paceSPerKm <= 0) return "—";
  const adjusted = unit === "mi" ? paceSPerKm * (METERS_PER_MILE / METERS_PER_KM) : paceSPerKm;
  const rounded = Math.round(adjusted);
  const m = Math.floor(rounded / 60);
  const s = rounded % 60;
  return `${m}:${String(s).padStart(2, "0")} /${unit}`;
}

export function calculateSpeedKmh(distanceM: number, durationS: number): number | null {
  if (distanceM <= 0 || durationS <= 0) return null;
  return (distanceM / 1000) / (durationS / 3600);
}

/**
 * Filters out planned runs and zero/invalid distances for actual metrics.
 */
export function getActualCompletedRuns<T extends RunRecord>(runs: T[]): T[] {
  return runs.filter(
    (r) => !r.is_planned && r.distance_m > 0 && r.elapsed_time_s > 0
  );
}

/**
 * Removes duplicate imported runs keyed by (source, external_id).
 * Manual runs are always kept.
 */
export function deduplicateRuns<T extends RunRecord>(runs: T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const r of runs) {
    if (r.external_id && r.source && r.source !== "manual") {
      const key = `${r.source}::${r.external_id}`;
      if (seen.has(key)) continue;
      seen.add(key);
    }
    result.push(r);
  }
  return result;
}

export interface AnnualRunningSummary {
  year: number;
  targetKm: number;
  totalDistanceM: number;
  totalDistanceKm: number;
  percentComplete: number;
  remainingKm: number;
  runCount: number;
  mandatoryRunCount: number;
  optionalEasyRunCount: number;
  averageDistanceM: number | null;
  longestRun: { date: string; distanceM: number; elapsedTimeS: number } | null;
  remainingDaysInYear: number;
  remainingWeeksInYear: number;
  requiredKmPerRemainingWeek: number | null;
  byType: Record<string, { count: number; distanceM: number }>;
  qualityCounts: {
    long: number;
    threshold: number;
    intervals: number;
  };
}

export function calculateAnnualRunningSummary(
  runs: RunRecord[],
  year: number,
  asOfDate: string,
  targetKm: number = 1000
): AnnualRunningSummary {
  const actual = deduplicateRuns(getActualCompletedRuns(runs)).filter((r) =>
    isDateInYear(r.date, year)
  );
  const yearBounds = getYearBounds(year);

  let totalDistanceM = 0;
  let mandatoryRunCount = 0;
  let optionalEasyRunCount = 0;
  let longestRun: AnnualRunningSummary["longestRun"] = null;
  const byType: Record<string, { count: number; distanceM: number }> = {};
  const qualityCounts = { long: 0, threshold: 0, intervals: 0 };

  for (const r of actual) {
    totalDistanceM += r.distance_m;
    if (r.is_optional && r.run_type === "easy") {
      optionalEasyRunCount++;
    } else {
      mandatoryRunCount++;
    }
    if (!longestRun || r.distance_m > longestRun.distanceM) {
      longestRun = {
        date: r.date,
        distanceM: r.distance_m,
        elapsedTimeS: r.elapsed_time_s,
      };
    }
    const existing = byType[r.run_type] ?? { count: 0, distanceM: 0 };
    existing.count += 1;
    existing.distanceM += r.distance_m;
    byType[r.run_type] = existing;

    if (r.run_type === "long") qualityCounts.long++;
    if (r.run_type === "threshold") qualityCounts.threshold++;
    if (r.run_type === "intervals") qualityCounts.intervals++;
  }

  const totalDistanceKm = totalDistanceM / 1000;
  const remainingKm = Math.max(0, targetKm - totalDistanceKm);
  const percentComplete = targetKm > 0 ? (totalDistanceKm / targetKm) * 100 : 0;

  let remainingDaysInYear = 0;
  if (asOfDate < yearBounds.startDate) {
    remainingDaysInYear = yearBounds.daysInYear;
  } else if (asOfDate <= yearBounds.endDate) {
    remainingDaysInYear = daysBetweenInclusive(asOfDate, yearBounds.endDate);
  }
  const remainingWeeksInYear = remainingDaysInYear / 7;
  const requiredKmPerRemainingWeek =
    remainingWeeksInYear > 0 ? remainingKm / remainingWeeksInYear : null;

  return {
    year,
    targetKm,
    totalDistanceM,
    totalDistanceKm,
    percentComplete,
    remainingKm,
    runCount: actual.length,
    mandatoryRunCount,
    optionalEasyRunCount,
    averageDistanceM: actual.length > 0 ? Math.round(totalDistanceM / actual.length) : null,
    longestRun,
    remainingDaysInYear,
    remainingWeeksInYear,
    requiredKmPerRemainingWeek,
    byType,
    qualityCounts,
  };
}

export type RaceGoalStatus =
  | "achieved" // strictly UNDER targetTimeS
  | "exact_target" // equal to targetTimeS — NOT labelled sub-target!
  | "in_progress" // slower than targetTimeS
  | "no_data"; // no verified PB/race logged for this distance

export interface RaceGoalEvaluation {
  key: RaceGoalKey;
  label: string;
  targetTimeS: number;
  displayTarget: string;
  subLabel: string;
  bestVerifiedTimeS: number | null;
  bestVerifiedDate: string | null;
  bestVerifiedSource: "pb_run" | "proof" | null;
  /** Positive means slower than target by N seconds; negative means faster by N seconds */
  gapSeconds: number | null;
  status: RaceGoalStatus;
  statusText: string;
}

/**
 * Evaluates strict "under" race targets.
 * Only runs explicitly flagged is_pb = true (or explicit race_goal_proofs) count as verified PBs!
 * A training run NOT marked as PB is NEVER inferred as an official race PB.
 */
export function evaluateRaceGoal(
  targetKey: RaceGoalKey,
  runs: RunRecord[],
  proofs: { distance_key: string; date: string; time_s: number }[] = []
): RaceGoalEvaluation {
  const def = RACE_TARGETS.find((t) => t.key === targetKey)!;
  const actualPbRuns = getActualCompletedRuns(runs).filter(
    (r) => r.is_pb && r.pb_distance_key === targetKey
  );

  let bestTimeS: number | null = null;
  let bestDate: string | null = null;
  let bestSource: RaceGoalEvaluation["bestVerifiedSource"] = null;

  for (const r of actualPbRuns) {
    if (bestTimeS === null || r.elapsed_time_s < bestTimeS) {
      bestTimeS = r.elapsed_time_s;
      bestDate = r.date;
      bestSource = "pb_run";
    }
  }

  for (const p of proofs) {
    if (p.distance_key !== targetKey || p.time_s <= 0) continue;
    if (bestTimeS === null || p.time_s < bestTimeS) {
      bestTimeS = p.time_s;
      bestDate = p.date;
      bestSource = "proof";
    }
  }

  if (bestTimeS === null) {
    return {
      key: def.key,
      label: def.label,
      targetTimeS: def.targetTimeS,
      displayTarget: def.displayTarget,
      subLabel: def.subLabel,
      bestVerifiedTimeS: null,
      bestVerifiedDate: null,
      bestVerifiedSource: null,
      gapSeconds: null,
      status: "no_data",
      statusText: "No verified result logged",
    };
  }

  const gapSeconds = bestTimeS - def.targetTimeS;
  if (bestTimeS < def.targetTimeS) {
    return {
      key: def.key,
      label: def.label,
      targetTimeS: def.targetTimeS,
      displayTarget: def.displayTarget,
      subLabel: def.subLabel,
      bestVerifiedTimeS: bestTimeS,
      bestVerifiedDate: bestDate,
      bestVerifiedSource: bestSource,
      gapSeconds,
      status: "achieved",
      statusText: `${def.subLabel} achieved (${formatDuration(Math.abs(gapSeconds))} under)`,
    };
  }

  if (bestTimeS === def.targetTimeS) {
    return {
      key: def.key,
      label: def.label,
      targetTimeS: def.targetTimeS,
      displayTarget: def.displayTarget,
      subLabel: def.subLabel,
      bestVerifiedTimeS: bestTimeS,
      bestVerifiedDate: bestDate,
      bestVerifiedSource: bestSource,
      gapSeconds: 0,
      status: "exact_target",
      statusText: "Target reached, sub-target not yet reached",
    };
  }

  return {
    key: def.key,
    label: def.label,
    targetTimeS: def.targetTimeS,
    displayTarget: def.displayTarget,
    subLabel: def.subLabel,
    bestVerifiedTimeS: bestTimeS,
    bestVerifiedDate: bestDate,
    bestVerifiedSource: bestSource,
    gapSeconds,
    status: "in_progress",
    statusText: `${formatDuration(gapSeconds)} above ${def.displayTarget}`,
  };
}

/**
 * Checks mandatory vs optional run session compliance for a week.
 * Optional easy runs are NEVER counted as missed commitments.
 */
export function evaluateWeeklyRunCompliance(
  scheduledSlots: { day_of_week: number; run_type: string | null; run_is_optional: boolean }[],
  actualRuns: RunRecord[],
  exceptionDates: Set<string> = new Set(),
  weekDates: string[] = []
): {
  mandatoryPlanned: number;
  mandatoryCompleted: number;
  optionalLogged: number;
} {
  const actual = deduplicateRuns(getActualCompletedRuns(actualRuns));
  let mandatoryPlanned = 0;

  for (const slot of scheduledSlots) {
    if (!slot.run_type || slot.run_is_optional) continue;
    const dateForSlot = weekDates[slot.day_of_week - 1];
    if (dateForSlot && exceptionDates.has(dateForSlot)) continue;
    mandatoryPlanned++;
  }

  const optionalLogged = actual.filter((r) => r.is_optional && r.run_type === "easy").length;
  const mandatoryRunsLogged = actual.filter((r) => !(r.is_optional && r.run_type === "easy")).length;

  return {
    mandatoryPlanned,
    mandatoryCompleted: Math.min(mandatoryRunsLogged, mandatoryPlanned),
    optionalLogged,
  };
}
