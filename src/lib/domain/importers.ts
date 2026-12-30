// Free-tier CSV parsers for Hevy workouts export and Strava activities.csv export.
// Preserves exact values, deduplicates via deterministic external_id, and never infers PBs.

import { DEFAULT_TIMEZONE, getLocalDateString, isValidDateString } from "../dates";
import { parseCsvRows } from "./csv";
import { KG_TO_LB } from "./strength";

// ---------------------------------------------------------------------------
// Shared helper: parse human date/timestamp strings safely
// ---------------------------------------------------------------------------
const MONTH_MAP: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

/**
 * Parses Hevy timestamp strings like "3 Jan 2027, 18:30", "2027-01-03 18:30:00",
 * or "Jan 3, 2027, 6:30 PM". Returns UTC-safe Date or null.
 */
export function parseFlexibleTimestamp(
  raw: string,
  assumeUtc = false
): Date | null {
  const s = raw.trim();
  if (!s) return null;

  // Already YYYY-MM-DD
  if (isValidDateString(s)) {
    return new Date(`${s}T12:00:00Z`);
  }

  // Hevy format: "3 Jan 2027, 18:30" (optionally with seconds)
  const hevyMatch = s.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (hevyMatch) {
    const [, dayStr, monStr, yearStr, hrStr, minStr, secStr] = hevyMatch;
    const month = MONTH_MAP[monStr!.toLowerCase()];
    if (month !== undefined) {
      const iso = `${yearStr}-${String(month + 1).padStart(2, "0")}-${String(Number(dayStr)).padStart(2, "0")}T${String(Number(hrStr)).padStart(2, "0")}:${minStr}:${secStr ?? "00"}${assumeUtc ? "Z" : "+05:30"}`;
      const d = new Date(iso);
      if (!Number.isNaN(d.getTime())) return d;
    }
  }

  // Strava format: "Jan 3, 2027, 6:30:00 AM"
  const stravaMatch = s.match(/^([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4}),\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (stravaMatch) {
    const [, monStr, dayStr, yearStr, hrStr, minStr, secStr, ampm] = stravaMatch;
    const month = MONTH_MAP[monStr!.toLowerCase()];
    if (month !== undefined) {
      let hour = Number(hrStr);
      if (ampm!.toUpperCase() === "PM" && hour < 12) hour += 12;
      if (ampm!.toUpperCase() === "AM" && hour === 12) hour = 0;
      const iso = `${yearStr}-${String(month + 1).padStart(2, "0")}-${String(Number(dayStr)).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${minStr}:${secStr ?? "00"}Z`;
      const d = new Date(iso);
      if (!Number.isNaN(d.getTime())) return d;
    }
  }

  const fallback = new Date(s);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

// ---------------------------------------------------------------------------
// 1. HEVY WORKOUTS CSV PARSER
// Columns: title, start_time, end_time, description, exercise_title,
//   superset_id, exercise_notes, set_index, set_type, weight_kg|weight_lbs,
//   reps, distance_km|distance_miles, duration_seconds, rpe
// ---------------------------------------------------------------------------
export interface ParsedHevySet {
  set_type: "warmup" | "working" | "drop" | "failure";
  is_hard_set: boolean;
  reps: number;
  load_kg: number;
  is_bodyweight: boolean;
  is_assisted: boolean;
  rpe: number | null;
}

export interface ParsedHevyExercise {
  exercise_name: string;
  superset_group: string | null;
  notes: string | null;
  sets: ParsedHevySet[];
}

export interface ParsedHevyWorkout {
  external_id: string;
  date: string;
  started_at: string | null;
  title: string;
  workout_type: "push" | "pull" | "legs" | "upper" | "lower" | "full_body" | "custom";
  duration_s: number | null;
  notes: string | null;
  exercises: ParsedHevyExercise[];
}

function inferWorkoutType(title: string): ParsedHevyWorkout["workout_type"] {
  const t = title.toLowerCase();
  if (t.includes("push")) return "push";
  if (t.includes("pull")) return "pull";
  if (t.includes("leg")) return "legs";
  if (t.includes("upper")) return "upper";
  if (t.includes("lower")) return "lower";
  if (t.includes("full body") || t.includes("fullbody")) return "full_body";
  return "custom";
}

function mapHevySetType(raw: string): ParsedHevySet["set_type"] {
  const v = raw.trim().toLowerCase();
  if (v.includes("warm")) return "warmup";
  if (v.includes("drop")) return "drop";
  if (v.includes("fail")) return "failure";
  return "working";
}

function makeHevyExternalId(startRaw: string, title: string): string {
  const slug = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60);
  const timeSlug = startRaw.trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
  return `hevy:${timeSlug}:${slug}`;
}

export function parseHevyCsv(
  text: string,
  timeZone: string = DEFAULT_TIMEZONE
): {
  workouts: ParsedHevyWorkout[];
  errors: { rowIndex: number; error: string }[];
  unitDetected: "kg" | "lbs";
  skippedNonRepSets: number;
} {
  const { headers, rows } = parseCsvRows(text);
  const idx = (name: string) => headers.findIndex((h) => h === name);

  const titleIdx = idx("title");
  const startIdx = idx("start_time");
  const endIdx = idx("end_time");
  const descIdx = idx("description");
  const exIdx = idx("exercise_title");
  const ssIdx = idx("superset_id");
  const exNotesIdx = idx("exercise_notes");
  const setTypeIdx = idx("set_type");
  const weightKgIdx = idx("weight_kg");
  const weightLbsIdx = idx("weight_lbs");
  const repsIdx = idx("reps");
  const rpeIdx = idx("rpe");

  if (titleIdx === -1 || startIdx === -1 || exIdx === -1 || repsIdx === -1) {
    return {
      workouts: [],
      errors: [
        {
          rowIndex: 0,
          error:
            "This doesn't look like a Hevy workouts CSV. Expected columns: title, start_time, exercise_title, reps.",
        },
      ],
      unitDetected: "kg",
      skippedNonRepSets: 0,
    };
  }

  const useLbs = weightKgIdx === -1 && weightLbsIdx !== -1;
  const weightIdx = useLbs ? weightLbsIdx : weightKgIdx;

  const workoutMap = new Map<
    string,
    {
      workout: ParsedHevyWorkout;
      exerciseMap: Map<string, ParsedHevyExercise>;
    }
  >();
  const errors: { rowIndex: number; error: string }[] = [];
  let skippedNonRepSets = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    const title = (row[titleIdx] ?? "").trim() || "Hevy Workout";
    const startRaw = (row[startIdx] ?? "").trim();
    const endRaw = endIdx >= 0 ? (row[endIdx] ?? "").trim() : "";
    const desc = descIdx >= 0 ? (row[descIdx] ?? "").trim() : "";
    const exName = (row[exIdx] ?? "").trim();
    const ssRaw = ssIdx >= 0 ? (row[ssIdx] ?? "").trim() : "";
    const exNotes = exNotesIdx >= 0 ? (row[exNotesIdx] ?? "").trim() : "";
    const setTypeRaw = setTypeIdx >= 0 ? (row[setTypeIdx] ?? "").trim() : "normal";
    const weightRaw = weightIdx >= 0 ? (row[weightIdx] ?? "").trim() : "";
    const repsRaw = (row[repsIdx] ?? "").trim();
    const rpeRaw = rpeIdx >= 0 ? (row[rpeIdx] ?? "").trim() : "";

    if (!startRaw || !exName) {
      errors.push({ rowIndex: i + 2, error: "Missing start_time or exercise_title" });
      continue;
    }

    const startDate = parseFlexibleTimestamp(startRaw, false);
    if (!startDate) {
      errors.push({ rowIndex: i + 2, error: `Could not parse start_time "${startRaw}"` });
      continue;
    }

    // Hevy exports cardio/plank rows with blank reps — skip cleanly with count
    const reps = Number(repsRaw);
    if (!repsRaw || !Number.isInteger(reps) || reps <= 0) {
      skippedNonRepSets++;
      continue;
    }

    let loadKg = 0;
    let isBodyweight = false;
    if (!weightRaw || Number(weightRaw) === 0) {
      isBodyweight = true;
      loadKg = 0;
    } else {
      const wVal = Number(weightRaw);
      if (!Number.isFinite(wVal) || wVal < 0) {
        errors.push({ rowIndex: i + 2, error: `Invalid weight "${weightRaw}"` });
        continue;
      }
      loadKg = useLbs ? Math.round((wVal / KG_TO_LB) * 100) / 100 : Math.round(wVal * 100) / 100;
    }

    const rpeNum = rpeRaw ? Number(rpeRaw) : null;
    const validRpe = rpeNum !== null && Number.isFinite(rpeNum) && rpeNum >= 1 && rpeNum <= 10 ? rpeNum : null;

    const extId = makeHevyExternalId(startRaw, title);
    let bucket = workoutMap.get(extId);
    if (!bucket) {
      const endDate = endRaw ? parseFlexibleTimestamp(endRaw, false) : null;
      const durationS =
        endDate && endDate.getTime() > startDate.getTime()
          ? Math.min(28800, Math.round((endDate.getTime() - startDate.getTime()) / 1000))
          : null;

      bucket = {
        workout: {
          external_id: extId,
          date: getLocalDateString(startDate, timeZone),
          started_at: startDate.toISOString(),
          title,
          workout_type: inferWorkoutType(title),
          duration_s: durationS,
          notes: desc || null,
          exercises: [],
        },
        exerciseMap: new Map(),
      };
      workoutMap.set(extId, bucket);
    }

    const exKey = `${exName.toLowerCase()}::${ssRaw}`;
    let ex = bucket.exerciseMap.get(exKey);
    if (!ex) {
      ex = {
        exercise_name: exName,
        superset_group: ssRaw ? `S${ssRaw}` : null,
        notes: exNotes || null,
        sets: [],
      };
      bucket.exerciseMap.set(exKey, ex);
      bucket.workout.exercises.push(ex);
    }

    const mappedType = mapHevySetType(setTypeRaw);
    ex.sets.push({
      set_type: mappedType,
      // Warm-up sets NEVER count as hard sets
      is_hard_set: mappedType !== "warmup",
      reps,
      load_kg: loadKg,
      is_bodyweight: isBodyweight,
      is_assisted: false,
      rpe: validRpe,
    });
  }

  return {
    workouts: Array.from(workoutMap.values())
      .map((b) => b.workout)
      .filter((w) => w.exercises.length > 0),
    errors,
    unitDetected: useLbs ? "lbs" : "kg",
    skippedNonRepSets,
  };
}

// ---------------------------------------------------------------------------
// 2. STRAVA activities.csv PARSER
// Note: Strava exports duplicate column names (e.g. "Distance", "Elapsed Time").
// First "Distance" is typically km (e.g. 5.23), second is meters (e.g. 5234.2).
// ---------------------------------------------------------------------------
export interface ParsedStravaRun {
  rowIndex: number;
  external_id: string;
  date: string;
  run_type: "easy" | "long" | "threshold" | "intervals" | "tempo" | "recovery" | "race" | "time_trial" | "other";
  distance_m: number;
  elapsed_time_s: number;
  moving_time_s: number | null;
  avg_hr: number | null;
  max_hr: number | null;
  elevation_gain_m: number | null;
  shoes: string | null;
  notes: string | null;
}

const STRAVA_RUN_TYPES = new Set(["run", "trail run", "virtual run"]);

function inferStravaRunType(
  name: string,
  workoutTypeRaw: string
): ParsedStravaRun["run_type"] {
  const n = name.toLowerCase();
  const wt = workoutTypeRaw.trim().toLowerCase();
  if (wt === "race" || wt === "1" || n.includes("race") || n.includes("5k tt")) return "race";
  if (n.includes("threshold") || wt === "3") return "threshold";
  if (n.includes("interval") || n.includes("repeat") || n.includes("track")) return "intervals";
  if (n.includes("tempo")) return "tempo";
  if (n.includes("long run") || n.includes("sunday long") || wt === "2") return "long";
  if (n.includes("recovery")) return "recovery";
  if (n.includes("easy")) return "easy";
  return "other";
}

function findAllHeaderIndices(headers: string[], name: string): number[] {
  const out: number[] = [];
  headers.forEach((h, i) => {
    if (h === name) out.push(i);
  });
  return out;
}

export function parseStravaActivitiesCsv(
  text: string,
  timeZone: string = DEFAULT_TIMEZONE
): {
  runs: ParsedStravaRun[];
  errors: { rowIndex: number; error: string }[];
  skippedNonRuns: number;
} {
  const { headers, rows } = parseCsvRows(text);
  const idx = (name: string) => headers.findIndex((h) => h === name);

  const idIdx = idx("activity id");
  const dateIdx = idx("activity date");
  const nameIdx = idx("activity name");
  const typeIdx = idx("activity type");
  const descIdx = idx("activity description");
  const workoutTypeIdx = idx("workout type");
  const movingIdx = idx("moving time");
  const avgHrIdx = idx("average heart rate");
  const maxHrIdx = idx("max heart rate");
  const elevIdx = idx("elevation gain");
  const gearIdx = idx("activity gear");

  const distIndices = findAllHeaderIndices(headers, "distance");
  const elapsedIndices = findAllHeaderIndices(headers, "elapsed time");

  if (idIdx === -1 || dateIdx === -1 || typeIdx === -1 || distIndices.length === 0 || elapsedIndices.length === 0) {
    return {
      runs: [],
      errors: [
        {
          rowIndex: 0,
          error:
            "This doesn't look like a Strava activities.csv export. Expected: Activity ID, Activity Date, Activity Type, Distance, Elapsed Time.",
        },
      ],
      skippedNonRuns: 0,
    };
  }

  const runs: ParsedStravaRun[] = [];
  const errors: { rowIndex: number; error: string }[] = [];
  let skippedNonRuns = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    const actType = (row[typeIdx] ?? "").trim().toLowerCase();
    if (!STRAVA_RUN_TYPES.has(actType)) {
      skippedNonRuns++;
      continue;
    }

    const actId = (row[idIdx] ?? "").trim();
    const rawDate = (row[dateIdx] ?? "").trim();
    const name = nameIdx >= 0 ? (row[nameIdx] ?? "").trim() : "";
    const desc = descIdx >= 0 ? (row[descIdx] ?? "").trim() : "";
    const wt = workoutTypeIdx >= 0 ? (row[workoutTypeIdx] ?? "").trim() : "";

    if (!actId || !rawDate) {
      errors.push({ rowIndex: i + 2, error: "Missing Activity ID or Activity Date" });
      continue;
    }

    const parsedDate = parseFlexibleTimestamp(rawDate, true);
    if (!parsedDate) {
      errors.push({ rowIndex: i + 2, error: `Could not parse Activity Date "${rawDate}"` });
      continue;
    }

    // Prefer the raw meters column (second "Distance" when present and looks like meters)
    let distanceM = 0;
    const firstDistRaw = Number((row[distIndices[0]!] ?? "").replace(/,/g, ""));
    const secondDistRaw =
      distIndices.length > 1 ? Number((row[distIndices[1]!] ?? "").replace(/,/g, "")) : NaN;

    if (Number.isFinite(secondDistRaw) && secondDistRaw > 0) {
      // Strava's second Distance column is in exact meters
      distanceM = Math.round(secondDistRaw);
    } else if (Number.isFinite(firstDistRaw) && firstDistRaw > 0) {
      // Fallback: first Distance column is km (e.g., 5.23) unless > 1000 which would be meters
      distanceM = firstDistRaw > 500 ? Math.round(firstDistRaw) : Math.round(firstDistRaw * 1000);
    }

    if (!Number.isFinite(distanceM) || distanceM <= 0 || distanceM > 500000) {
      errors.push({ rowIndex: i + 2, error: "Invalid or zero distance" });
      continue;
    }

    const elapsedRaw = Number((row[elapsedIndices[0]!] ?? "").replace(/,/g, ""));
    const elapsedS = Number.isFinite(elapsedRaw) && elapsedRaw > 0 ? Math.round(elapsedRaw) : 0;
    if (elapsedS <= 0 || elapsedS > 604800) {
      errors.push({ rowIndex: i + 2, error: "Invalid or zero elapsed time" });
      continue;
    }

    const movingRaw = movingIdx >= 0 ? Number((row[movingIdx] ?? "").replace(/,/g, "")) : NaN;
    const avgHrRaw = avgHrIdx >= 0 ? Number(row[avgHrIdx]) : NaN;
    const maxHrRaw = maxHrIdx >= 0 ? Number(row[maxHrIdx]) : NaN;
    const elevRaw = elevIdx >= 0 ? Number(row[elevIdx]) : NaN;
    const shoes = gearIdx >= 0 ? (row[gearIdx] ?? "").trim() || null : null;

    const noteParts = [name, desc].filter(Boolean);

    runs.push({
      rowIndex: i + 2,
      external_id: `strava:${actId}`,
      date: getLocalDateString(parsedDate, timeZone),
      run_type: inferStravaRunType(name, wt),
      distance_m: distanceM,
      elapsed_time_s: elapsedS,
      moving_time_s: Number.isFinite(movingRaw) && movingRaw > 0 ? Math.round(movingRaw) : null,
      avg_hr: Number.isFinite(avgHrRaw) && avgHrRaw >= 30 && avgHrRaw <= 250 ? Math.round(avgHrRaw) : null,
      max_hr: Number.isFinite(maxHrRaw) && maxHrRaw >= 30 && maxHrRaw <= 260 ? Math.round(maxHrRaw) : null,
      elevation_gain_m: Number.isFinite(elevRaw) && elevRaw >= 0 && elevRaw <= 20000 ? Math.round(elevRaw) : null,
      shoes,
      notes: noteParts.length > 0 ? noteParts.join(" — ").slice(0, 1900) : null,
    });
  }

  return { runs, errors, skippedNonRuns };
}
