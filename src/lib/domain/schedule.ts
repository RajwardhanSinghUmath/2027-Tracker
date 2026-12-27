// Weekly schedule conflict & density helpers (never silently mutates user schedule).

import { DAY_NAMES } from "../dates";

export interface ScheduleSlotInput {
  day_of_week: number;
  is_rest_day: boolean;
  lift_type: string | null;
  lift_label: string | null;
  run_type: string | null;
  run_is_optional: boolean;
  planned_run_distance_m?: number | null;
  planned_run_duration_s?: number | null;
  notes?: string | null;
}

export interface ScheduleWarning {
  dayOfWeek: number;
  severity: "info" | "warning";
  message: string;
}

export function analyzeWeeklySchedule(slots: ScheduleSlotInput[]): {
  liftingDays: number;
  mandatoryRuns: number;
  optionalRuns: number;
  restDays: number;
  warnings: ScheduleWarning[];
} {
  let liftingDays = 0;
  let mandatoryRuns = 0;
  let optionalRuns = 0;
  let restDays = 0;
  const warnings: ScheduleWarning[] = [];

  for (const slot of slots) {
    const dayName = DAY_NAMES[slot.day_of_week] ?? `Day ${slot.day_of_week}`;
    const hasLift = !slot.is_rest_day && Boolean(slot.lift_type);
    const hasRun = Boolean(slot.run_type);
    const isMandatoryQualityRun =
      hasRun && !slot.run_is_optional && (slot.run_type === "threshold" || slot.run_type === "intervals" || slot.run_type === "long");

    if (hasLift) liftingDays++;
    if (hasRun) {
      if (slot.run_is_optional) optionalRuns++;
      else mandatoryRuns++;
    }
    if (slot.is_rest_day || (!hasLift && (!hasRun || slot.run_is_optional))) {
      restDays++;
    }

    if (slot.lift_type === "legs" && isMandatoryQualityRun) {
      warnings.push({
        dayOfWeek: slot.day_of_week,
        severity: "warning",
        message: `${dayName}: Quality run (${slot.run_type}) is paired with Legs day. Consider moving it to a Push or Pull day.`,
      });
    }

    if (hasLift && slot.run_type === "long" && !slot.run_is_optional) {
      warnings.push({
        dayOfWeek: slot.day_of_week,
        severity: "warning",
        message: `${dayName}: Long run and lifting (${slot.lift_label ?? slot.lift_type}) are stacked on the same day.`,
      });
    }

    if (hasLift && isMandatoryQualityRun && slot.lift_type !== "legs" && slot.run_type !== "long") {
      warnings.push({
        dayOfWeek: slot.day_of_week,
        severity: "info",
        message: `${dayName}: Double session (${slot.lift_label ?? slot.lift_type} + ${slot.run_type} run). Manage recovery accordingly.`,
      });
    }
  }

  return { liftingDays, mandatoryRuns, optionalRuns, restDays, warnings };
}
