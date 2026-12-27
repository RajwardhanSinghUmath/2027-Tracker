import { describe, it, expect } from "vitest";
import {
  getWeekBounds,
  getLocalDateString,
  isDateInYear,
  clampDateRangeToYear,
  parseDurationToSeconds,
  formatDuration,
  getYearBounds,
} from "../src/lib/dates";
import { calculatePeriodStepSummary, getResolvedStepForDate } from "../src/lib/domain/steps";
import {
  calculateAnnualRunningSummary,
  calculatePaceSecondsPerUnit,
  deduplicateRuns,
  evaluateRaceGoal,
  evaluateWeeklyRunCompliance,
  formatPace,
} from "../src/lib/domain/running";
import {
  calculateVolume,
  countHardSets,
  estimateOneRepMaxEpley,
  evaluateMainLiftTarget,
  sortExerciseHistory,
} from "../src/lib/domain/strength";
import { buildWeightTrend, calculateWeightSummary } from "../src/lib/domain/body";
import { parseRunsCsv, parseStepsCsv } from "../src/lib/domain/csv";
import { isAuthorizedOwnerEmail } from "../src/lib/supabase/owner";

describe("A. Step tracking correctness (exact integers, missing != zero)", () => {
  it("sums 10,000 Monday + 20,000 Tuesday = 30,000 recorded, flags 5 missing days, target 105,000", () => {
    const summary = calculatePeriodStepSummary(
      [
        { date: "2027-01-04", steps: 10000, source: "manual" }, // Mon
        { date: "2027-01-05", steps: 20000, source: "manual" }, // Tue
      ],
      "2027-01-04",
      "2027-01-10",
      15000
    );

    expect(summary.recordedTotal).toBe(30000);
    expect(summary.periodTarget).toBe(105000);
    expect(summary.recordedDays).toBe(2);
    expect(summary.missingDays).toBe(5);
    expect(summary.isPartial).toBe(true);
    expect(summary.surplusOrDeficit).toBe(-75000);
    expect(summary.surplusOrDeficitOnRecordedDays).toBe(0); // 30k vs 2 * 15k
    expect(summary.averagePerRecordedDay).toBe(15000);
    expect(summary.averagePerCalendarDay).toBe(Math.round(30000 / 7));
    expect(summary.daysAboveTarget).toBe(1);
    expect(summary.daysBelowTarget).toBe(1);
    expect(summary.days.filter((d) => d.status === "missing")).toHaveLength(5);
    expect(summary.days.find((d) => d.date === "2027-01-06")?.steps).toBeNull();
  });

  it("calculates proportional target for partial weeks at year boundary", () => {
    // Jan 1 - Jan 3, 2027 (Fri–Sun, 3 calendar days)
    const summary = calculatePeriodStepSummary(
      [
        { date: "2027-01-01", steps: 16000, source: "manual" },
        { date: "2027-01-02", steps: 14000, source: "manual" },
        { date: "2027-01-03", steps: 15000, source: "manual" },
      ],
      "2027-01-01",
      "2027-01-03",
      15000
    );

    expect(summary.calendarDays).toBe(3);
    expect(summary.periodTarget).toBe(45000);
    expect(summary.recordedTotal).toBe(45000);
    expect(summary.isPartialCalendarPeriod).toBe(true);
    expect(summary.missingDays).toBe(0);
    expect(summary.surplusOrDeficit).toBe(0);
    expect(summary.daysAtTarget).toBe(1);
  });

  it("avoids double-counting when manual and imported sources exist for same date", () => {
    const resolved = getResolvedStepForDate([
      { date: "2027-01-04", steps: 12100, source: "health_connect" },
      { date: "2027-01-04", steps: 12500, source: "manual" },
    ]);
    expect(resolved?.steps).toBe(12500);
    expect(resolved?.source).toBe("manual");
  });
});

describe("B. Running calculations & strict sub-time targets", () => {
  it("calculates pace accurately for km and seconds", () => {
    expect(calculatePaceSecondsPerUnit(5000, 1500, "km")).toBe(300);
    expect(formatPace(5000, 1500, "km")).toBe("5:00 /km");
    expect(formatPace(10000, 3330, "km")).toBe("5:33 /km");
    expect(calculatePaceSecondsPerUnit(0, 1500, "km")).toBeNull();
    expect(formatPace(5000, 0, "km")).toBe("—");
  });

  it("sums only actual completed runs within the year and excludes planned & duplicate runs", () => {
    const summary = calculateAnnualRunningSummary(
      [
        { date: "2027-01-03", run_type: "long", is_optional: false, is_planned: false, distance_m: 12500, elapsed_time_s: 4500, source: "manual" },
        { date: "2027-01-05", run_type: "threshold", is_optional: false, is_planned: true, distance_m: 5000, elapsed_time_s: 1500, source: "manual" }, // planned -> excluded
        { date: "2027-01-06", run_type: "easy", is_optional: true, is_planned: false, distance_m: 4000, elapsed_time_s: 1600, source: "imported", external_id: "ext-1" },
        { date: "2027-01-06", run_type: "easy", is_optional: true, is_planned: false, distance_m: 4000, elapsed_time_s: 1600, source: "imported", external_id: "ext-1" }, // duplicate -> excluded
        { date: "2026-12-31", run_type: "easy", is_optional: false, is_planned: false, distance_m: 10000, elapsed_time_s: 3600, source: "manual" }, // wrong year -> excluded
      ],
      2027,
      "2027-01-07",
      1000
    );

    expect(summary.totalDistanceM).toBe(16500);
    expect(summary.totalDistanceKm).toBe(16.5);
    expect(summary.runCount).toBe(2);
    expect(summary.mandatoryRunCount).toBe(1);
    expect(summary.optionalEasyRunCount).toBe(1);
    expect(summary.longestRun?.distanceM).toBe(12500);
  });

  it("excludes optional easy runs from mandatory run compliance", () => {
    const slots = [
      { day_of_week: 1, run_type: "threshold", run_is_optional: false },
      { day_of_week: 4, run_type: "intervals", run_is_optional: false },
      { day_of_week: 6, run_type: "easy", run_is_optional: true },
      { day_of_week: 7, run_type: "long", run_is_optional: false },
    ];
    const compliance = evaluateWeeklyRunCompliance(slots, [
      { date: "2027-01-04", run_type: "threshold", is_optional: false, is_planned: false, distance_m: 5200, elapsed_time_s: 1560 },
      { date: "2027-01-07", run_type: "intervals", is_optional: false, is_planned: false, distance_m: 5800, elapsed_time_s: 1740 },
      { date: "2027-01-10", run_type: "long", is_optional: false, is_planned: false, distance_m: 14000, elapsed_time_s: 5100 },
    ]);
    expect(compliance.mandatoryPlanned).toBe(3);
    expect(compliance.mandatoryCompleted).toBe(3);
    expect(compliance.optionalLogged).toBe(0);
  });

  it("enforces STRICT 'under' semantics for 5K, 10K, HM, and Marathon", () => {
    const exact5k = evaluateRaceGoal("5k", [
      { date: "2027-03-01", run_type: "race", is_optional: false, is_planned: false, distance_m: 5000, elapsed_time_s: 1500, is_pb: true, pb_distance_key: "5k" },
    ]);
    expect(exact5k.status).toBe("exact_target");
    expect(exact5k.statusText.toLowerCase()).not.toContain("achieved");

    const sub5k = evaluateRaceGoal("5k", [
      { date: "2027-04-01", run_type: "race", is_optional: false, is_planned: false, distance_m: 5000, elapsed_time_s: 1499, is_pb: true, pb_distance_key: "5k" },
    ]);
    expect(sub5k.status).toBe("achieved");

    const exact10k = evaluateRaceGoal("10k", [
      { date: "2027-05-01", run_type: "race", is_optional: false, is_planned: false, distance_m: 10000, elapsed_time_s: 3600, is_pb: true, pb_distance_key: "10k" },
    ]);
    expect(exact10k.status).toBe("exact_target");

    const exactHm = evaluateRaceGoal("hm", [
      { date: "2027-06-01", run_type: "race", is_optional: false, is_planned: false, distance_m: 21097, elapsed_time_s: 7200, is_pb: true, pb_distance_key: "hm" },
    ]);
    expect(exactHm.status).toBe("exact_target");

    const exactMarathon = evaluateRaceGoal("marathon", [
      { date: "2027-11-01", run_type: "race", is_optional: false, is_planned: false, distance_m: 42195, elapsed_time_s: 18000, is_pb: true, pb_distance_key: "marathon" },
    ]);
    expect(exactMarathon.status).toBe("exact_target");

    // Non-PB training run must NEVER be inferred as a PB
    const nonPbRun = evaluateRaceGoal("5k", [
      { date: "2027-02-01", run_type: "threshold", is_optional: false, is_planned: false, distance_m: 5000, elapsed_time_s: 1400, is_pb: false, pb_distance_key: "5k" },
    ]);
    expect(nonPbRun.status).toBe("no_data");
  });

  it("deduplicates imported runs by (source, external_id)", () => {
    const deduped = deduplicateRuns([
      { date: "2027-02-01", run_type: "easy", is_optional: false, is_planned: false, distance_m: 5000, elapsed_time_s: 1800, source: "imported", external_id: "abc" },
      { date: "2027-02-01", run_type: "easy", is_optional: false, is_planned: false, distance_m: 5000, elapsed_time_s: 1800, source: "imported", external_id: "abc" },
      { date: "2027-02-01", run_type: "easy", is_optional: false, is_planned: false, distance_m: 3000, elapsed_time_s: 1100, source: "manual" },
    ]);
    expect(deduped).toHaveLength(2);
  });
});

describe("C. Strength calculations (Epley est. 1RM vs tested 1RM, hard sets)", () => {
  it("computes Epley estimated 1RM rounded to nearest 0.5 kg", () => {
    expect(estimateOneRepMaxEpley(70, 5)).toBe(81.5); // 70 * (1 + 5/30) = 81.666 -> 81.5
    expect(estimateOneRepMaxEpley(80, 1)).toBe(80);
    expect(estimateOneRepMaxEpley(0, 10)).toBeNull();
  });

  it("excludes warm-up sets from hard-set count and volume", () => {
    const sets = [
      { set_type: "warmup" as const, is_hard_set: false, reps: 10, load_kg: 40, is_bodyweight: false, is_assisted: false },
      { set_type: "warmup" as const, is_hard_set: true, reps: 5, load_kg: 60, is_bodyweight: false, is_assisted: false }, // still warmup!
      { set_type: "working" as const, is_hard_set: true, reps: 8, load_kg: 70, is_bodyweight: false, is_assisted: false },
      { set_type: "working" as const, is_hard_set: true, reps: 12, load_kg: 0, is_bodyweight: true, is_assisted: false },
    ];
    expect(countHardSets(sets)).toBe(2);
    const vol = calculateVolume(sets);
    expect(vol.loadedVolumeKg).toBe(560);
    expect(vol.bodyweightReps).toBe(12);
  });

  it("keeps tested 1RM separate from estimated 1RM when evaluating target", () => {
    const res = evaluateMainLiftTarget(
      "bench",
      80,
      [{ lift_key: "bench", load_kg: 75, reps: 1, is_tested_1rm: true, date: "2027-03-01" }],
      [
        {
          date: "2027-03-10",
          workoutId: "w1",
          exerciseName: "Barbell Bench Press",
          sets: [{ set_type: "working", is_hard_set: true, reps: 5, load_kg: 70, is_bodyweight: false, is_assisted: false }],
        },
      ]
    );
    expect(res.tested1rmKg).toBe(75);
    expect(res.estimated1rmKg).toBe(81.5);
    expect(res.isAchievedVerified).toBe(false); // est. 81.5 >= 80 does NOT mark goal achieved!
    expect(res.gapToTargetKg).toBe(5);
  });

  it("sorts exercise history by date", () => {
    const sorted = sortExerciseHistory(
      [
        { date: "2027-01-05", workoutId: "a", exerciseName: "Squat", sets: [] },
        { date: "2027-01-12", workoutId: "b", exerciseName: "Squat", sets: [] },
        { date: "2027-01-02", workoutId: "c", exerciseName: "Squat", sets: [] },
      ],
      "desc"
    );
    expect(sorted.map((s) => s.date)).toEqual(["2027-01-12", "2027-01-05", "2027-01-02"]);
  });
});

describe("D. Body metrics (missing dates & moving averages)", () => {
  it("never fabricates values for missing days and flags long gaps", () => {
    const trend = buildWeightTrend([
      { date: "2027-01-01", weight_kg: 78 },
      { date: "2027-01-02", weight_kg: 77.6 },
      { date: "2027-01-15", weight_kg: 76.8 },
    ]);
    expect(trend).toHaveLength(3);
    expect(trend[1]?.ma7).toBe(77.8);
    expect(trend[2]?.hasLongGapBefore).toBe(true);
    expect(trend[2]?.ma7).toBe(76.8); // only 1 entry in [Jan 9, Jan 15]
    expect(trend[2]?.ma30).toBe(77.47); // avg of 78, 77.6, 76.8

    const summary = calculateWeightSummary([], 70, "2027-01-04", "2027-01-10");
    expect(summary.latestWeightKg).toBeNull();
    expect(summary.measurementCount).toBe(0);
  });
});

describe("E. Dates, Asia/Kolkata, Monday–Sunday weeks, year boundaries", () => {
  it("uses Monday–Sunday weeks", () => {
    const w = getWeekBounds("2027-01-03"); // Sunday Jan 3, 2027
    expect(w.weekStart).toBe("2026-12-28");
    expect(w.weekEnd).toBe("2027-01-03");
    expect(w.dates).toHaveLength(7);

    const clamped = clampDateRangeToYear(w.weekStart, w.weekEnd, 2027);
    expect(clamped).toEqual({
      startDate: "2027-01-01",
      endDate: "2027-01-03",
      isPartial: true,
    });
  });

  it("handles Asia/Kolkata UTC+05:30 rollover properly", () => {
    // 2026-12-31 19:00:00Z = 2027-01-01 00:30:00 IST
    expect(getLocalDateString(new Date("2026-12-31T19:00:00.000Z"), "Asia/Kolkata")).toBe("2027-01-01");
    expect(isDateInYear("2027-01-01", 2027)).toBe(true);
    expect(isDateInYear("2026-12-31", 2027)).toBe(false);
    expect(getYearBounds(2027).daysInYear).toBe(365);
    expect(getYearBounds(2028).daysInYear).toBe(366);
  });

  it("parses and formats durations cleanly", () => {
    expect(parseDurationToSeconds("24:59")).toBe(1499);
    expect(parseDurationToSeconds("1:59:59")).toBe(7199);
    expect(parseDurationToSeconds("25:60")).toBeNull();
    expect(formatDuration(7200)).toBe("2:00:00");
  });
});

describe("F. CSV parsing & Owner allowlist", () => {
  it("parses valid and invalid step CSV rows", () => {
    const parsed = parseStepsCsv("date,steps,notes\n2027-01-01,15234,good walk\n2027-01-02,-5,bad");
    expect(parsed).toHaveLength(2);
    expect(parsed[0]?.steps).toBe(15234);
    expect(parsed[0]?.error).toBeUndefined();
    expect(parsed[1]?.error).toBeDefined();
  });

  it("parses run CSV rows with validation", () => {
    const parsed = parseRunsCsv("date,run_type,distance_km,duration\n2027-01-03,long,12.5,1:15:00\n2027-01-04,easy,0,10:00");
    expect(parsed[0]?.distance_m).toBe(12500);
    expect(parsed[0]?.elapsed_time_s).toBe(4500);
    expect(parsed[1]?.error).toBeDefined();
  });

  it("enforces OWNER_EMAIL allowlist strictly when set", () => {
    const prev = process.env.OWNER_EMAIL;
    process.env.OWNER_EMAIL = "owner@example.com";
    expect(isAuthorizedOwnerEmail("owner@example.com")).toBe(true);
    expect(isAuthorizedOwnerEmail("OWNER@EXAMPLE.COM")).toBe(true);
    expect(isAuthorizedOwnerEmail("intruder@example.com")).toBe(false);
    expect(isAuthorizedOwnerEmail(null)).toBe(false);
    if (prev === undefined) delete process.env.OWNER_EMAIL;
    else process.env.OWNER_EMAIL = prev;
  });
});
