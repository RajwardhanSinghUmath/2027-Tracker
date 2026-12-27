// Domain calculations for Body Metrics / Physique.
// Never fabricates weights for missing days; moving averages use ONLY actual entries within the window.

import { addDays, daysBetweenInclusive } from "../dates";

export interface BodyMetricRecord {
  id?: string;
  date: string; // YYYY-MM-DD
  weight_kg: number | null;
  waist_cm?: number | null;
  chest_cm?: number | null;
  arm_relaxed_cm?: number | null;
  arm_flexed_cm?: number | null;
  thigh_cm?: number | null;
  calf_cm?: number | null;
  neck_cm?: number | null;
  body_fat_pct?: number | null;
  body_fat_method?: string | null;
  notes?: string | null;
}

export interface WeightTrendPoint {
  date: string;
  weight_kg: number;
  ma7: number | null;
  ma30: number | null;
  /** Flag to break chart lines cleanly across gaps (> maxGapDays) */
  hasLongGapBefore: boolean;
}

/**
 * Builds a gap-aware weight trend series.
 * Moving averages (7-day / 30-day) average ONLY recorded weigh-ins whose calendar date
 * falls within [date - (window-1), date]. Missing days are NOT interpolated or treated as zero.
 */
export function buildWeightTrend(
  records: BodyMetricRecord[],
  maxGapDays: number = 7
): WeightTrendPoint[] {
  const valid = records
    .filter((r): r is BodyMetricRecord & { weight_kg: number } => r.weight_kg !== null && r.weight_kg > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  return valid.map((current, idx) => {
    const start7 = addDays(current.date, -6);
    const start30 = addDays(current.date, -29);

    const win7 = valid.filter((r) => r.date >= start7 && r.date <= current.date);
    const win30 = valid.filter((r) => r.date >= start30 && r.date <= current.date);

    const avg = (arr: { weight_kg: number }[]) =>
      arr.length > 0
        ? Math.round((arr.reduce((sum, x) => sum + x.weight_kg, 0) / arr.length) * 100) / 100
        : null;

    const prev = idx > 0 ? valid[idx - 1] : null;
    const gap = prev ? daysBetweenInclusive(prev.date, current.date) - 1 : 0;

    return {
      date: current.date,
      weight_kg: current.weight_kg,
      ma7: avg(win7),
      ma30: avg(win30),
      hasLongGapBefore: gap > maxGapDays,
    };
  });
}

export interface WeightPeriodSummary {
  latestWeightKg: number | null;
  latestDate: string | null;
  startingWeightKg: number | null;
  startingDate: string | null;
  changeFromStartKg: number | null;
  distanceToTargetKg: number | null; // latest - target (positive = above target)
  targetKg: number;
  currentWeekAvgKg: number | null;
  previousWeekAvgKg: number | null;
  weekOverWeekChangeKg: number | null;
  rateKgPerWeek: number | null;
  measurementCount: number;
}

export function calculateWeightSummary(
  records: BodyMetricRecord[],
  targetKg: number = 70,
  currentWeekStart: string,
  currentWeekEnd: string
): WeightPeriodSummary {
  const valid = records
    .filter((r): r is BodyMetricRecord & { weight_kg: number } => r.weight_kg !== null && r.weight_kg > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (valid.length === 0) {
    return {
      latestWeightKg: null,
      latestDate: null,
      startingWeightKg: null,
      startingDate: null,
      changeFromStartKg: null,
      distanceToTargetKg: null,
      targetKg,
      currentWeekAvgKg: null,
      previousWeekAvgKg: null,
      weekOverWeekChangeKg: null,
      rateKgPerWeek: null,
      measurementCount: 0,
    };
  }

  const first = valid[0]!;
  const last = valid[valid.length - 1]!;
  const prevWeekStart = addDays(currentWeekStart, -7);
  const prevWeekEnd = addDays(currentWeekStart, -1);

  const curWeekVals = valid.filter((r) => r.date >= currentWeekStart && r.date <= currentWeekEnd);
  const prevWeekVals = valid.filter((r) => r.date >= prevWeekStart && r.date <= prevWeekEnd);

  const mean = (arr: { weight_kg: number }[]) =>
    arr.length > 0
      ? Math.round((arr.reduce((s, r) => s + r.weight_kg, 0) / arr.length) * 100) / 100
      : null;

  const currentWeekAvgKg = mean(curWeekVals);
  const previousWeekAvgKg = mean(prevWeekVals);
  const weekOverWeekChangeKg =
    currentWeekAvgKg !== null && previousWeekAvgKg !== null
      ? Math.round((currentWeekAvgKg - previousWeekAvgKg) * 100) / 100
      : null;

  const spanDays = daysBetweenInclusive(first.date, last.date) - 1;
  const rateKgPerWeek =
    spanDays >= 14
      ? Math.round((((last.weight_kg - first.weight_kg) / spanDays) * 7) * 100) / 100
      : null;

  return {
    latestWeightKg: last.weight_kg,
    latestDate: last.date,
    startingWeightKg: first.weight_kg,
    startingDate: first.date,
    changeFromStartKg: Math.round((last.weight_kg - first.weight_kg) * 100) / 100,
    distanceToTargetKg: Math.round((last.weight_kg - targetKg) * 100) / 100,
    targetKg,
    currentWeekAvgKg,
    previousWeekAvgKg,
    weekOverWeekChangeKg,
    rateKgPerWeek,
    measurementCount: valid.length,
  };
}
