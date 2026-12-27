// Domain calculations for Step Tracking (exact integers, missing != zero).

import { enumerateDates } from "../dates";

export interface StepRecord {
  id?: string;
  date: string; // YYYY-MM-DD
  steps: number; // exact non-negative integer
  source: string;
  notes?: string | null;
}

export interface AggregatedDailySteps {
  date: string;
  steps: number | null; // null means missing (NOT zero)
  differenceFromTarget: number | null;
  status: "above" | "at_target" | "below" | "missing";
  sources: string[];
  notes: string | null;
}

export interface PeriodStepSummary {
  startDate: string;
  endDate: string;
  calendarDays: number;
  isPartial: boolean; // true when < 7 days or contains missing days when evaluating completeness
  isPartialCalendarPeriod: boolean;
  dailyTarget: number;
  periodTarget: number;
  recordedTotal: number;
  recordedDays: number;
  missingDays: number;
  daysAboveTarget: number;
  daysAtTarget: number;
  daysBelowTarget: number;
  /** Recorded total minus full period target. Always check missingDays before interpreting! */
  surplusOrDeficit: number;
  /** Surplus/deficit compared strictly against days that have logged data */
  surplusOrDeficitOnRecordedDays: number;
  averagePerCalendarDay: number | null; // null only if 0 calendar days
  averagePerRecordedDay: number | null; // null if 0 recorded days
  bestDay: { date: string; steps: number } | null;
  lowestRecordedDay: { date: string; steps: number } | null;
  longestStreakMeetingTarget: number;
  days: AggregatedDailySteps[];
}

/**
 * Deterministic daily aggregation rule when multiple sources exist:
 * - If a single source exists for a date, use its exact integer value.
 * - If 'manual' exists alongside imported sources, manual takes precedence (user correction wins).
 * - Otherwise take the highest-priority source (health_connect > samsung_health > csv_import > other),
 *   never summing two sources for the same date to avoid double counting.
 */
const SOURCE_PRIORITY: Record<string, number> = {
  manual: 1,
  health_connect: 2,
  samsung_health: 3,
  csv_import: 4,
  other: 5,
};

export function resolveDailyStepsByDate(records: StepRecord[]): Map<string, StepRecord[]> {
  const map = new Map<string, StepRecord[]>();
  for (const r of records) {
    if (!Number.isInteger(r.steps) || r.steps < 0) continue;
    const existing = map.get(r.date) ?? [];
    existing.push(r);
    map.set(r.date, existing);
  }
  return map;
}

export function getResolvedStepForDate(records: StepRecord[]): StepRecord | null {
  if (records.length === 0) return null;
  const sorted = [...records].sort((a, b) => {
    const pa = SOURCE_PRIORITY[a.source] ?? 99;
    const pb = SOURCE_PRIORITY[b.source] ?? 99;
    return pa - pb;
  });
  return sorted[0] ?? null;
}

export function calculatePeriodStepSummary(
  records: StepRecord[],
  startDate: string,
  endDate: string,
  dailyTarget: number = 15000
): PeriodStepSummary {
  const dates = enumerateDates(startDate, endDate);
  const byDate = resolveDailyStepsByDate(records);
  const calendarDays = dates.length;
  const periodTarget = dailyTarget * calendarDays;
  const isPartialCalendarPeriod = calendarDays !== 7;

  let recordedTotal = 0;
  let recordedDays = 0;
  let missingDays = 0;
  let daysAboveTarget = 0;
  let daysAtTarget = 0;
  let daysBelowTarget = 0;
  let bestDay: { date: string; steps: number } | null = null;
  let lowestRecordedDay: { date: string; steps: number } | null = null;
  let currentStreak = 0;
  let longestStreak = 0;

  const days: AggregatedDailySteps[] = dates.map((date) => {
    const dayRecords = byDate.get(date) ?? [];
    const resolved = getResolvedStepForDate(dayRecords);

    if (!resolved) {
      missingDays++;
      currentStreak = 0;
      return {
        date,
        steps: null,
        differenceFromTarget: null,
        status: "missing",
        sources: [],
        notes: null,
      };
    }

    const steps = resolved.steps;
    const diff = steps - dailyTarget;
    recordedTotal += steps;
    recordedDays++;

    let status: AggregatedDailySteps["status"];
    if (steps > dailyTarget) {
      status = "above";
      daysAboveTarget++;
      currentStreak++;
    } else if (steps === dailyTarget) {
      status = "at_target";
      daysAtTarget++;
      currentStreak++;
    } else {
      status = "below";
      daysBelowTarget++;
      currentStreak = 0;
    }

    if (currentStreak > longestStreak) longestStreak = currentStreak;
    if (!bestDay || steps > bestDay.steps) bestDay = { date, steps };
    if (!lowestRecordedDay || steps < lowestRecordedDay.steps) {
      lowestRecordedDay = { date, steps };
    }

    return {
      date,
      steps,
      differenceFromTarget: diff,
      status,
      sources: dayRecords.map((r) => r.source),
      notes: resolved.notes ?? null,
    };
  });

  const averagePerCalendarDay =
    calendarDays > 0 ? Math.round(recordedTotal / calendarDays) : null;
  const averagePerRecordedDay =
    recordedDays > 0 ? Math.round(recordedTotal / recordedDays) : null;

  return {
    startDate,
    endDate,
    calendarDays,
    isPartial: missingDays > 0 || isPartialCalendarPeriod,
    isPartialCalendarPeriod,
    dailyTarget,
    periodTarget,
    recordedTotal,
    recordedDays,
    missingDays,
    daysAboveTarget,
    daysAtTarget,
    daysBelowTarget,
    surplusOrDeficit: recordedTotal - periodTarget,
    surplusOrDeficitOnRecordedDays: recordedTotal - recordedDays * dailyTarget,
    averagePerCalendarDay,
    averagePerRecordedDay,
    bestDay,
    lowestRecordedDay,
    longestStreakMeetingTarget: longestStreak,
    days,
  };
}
