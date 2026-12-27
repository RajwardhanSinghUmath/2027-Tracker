// CSV export/import utilities with RFC-4180 escaping, validation, and duplicate preview.

import { isValidDateString, parseDurationToSeconds } from "../dates";

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsv(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(",");
  const body = rows.map((row) => row.map(escapeCsvCell).join(",")).join("\n");
  return body ? `${headerLine}\n${body}` : headerLine;
}

export function parseCsvRows(text: string): { headers: string[]; rows: string[][] } {
  const normalized = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\n") {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) records.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c.length > 0)) records.push(row);
  }

  if (records.length === 0) return { headers: [], rows: [] };
  const [headers, ...rows] = records;
  return {
    headers: (headers ?? []).map((h) => h.toLowerCase().trim()),
    rows,
  };
}

export interface ParsedStepImportRow {
  rowIndex: number;
  date: string;
  steps: number;
  notes: string | null;
  error?: string;
}

export function parseStepsCsv(text: string): ParsedStepImportRow[] {
  const { headers, rows } = parseCsvRows(text);
  const dateIdx = headers.findIndex((h) => h === "date");
  const stepsIdx = headers.findIndex((h) => h === "steps" || h === "step_count" || h === "count");
  const notesIdx = headers.findIndex((h) => h === "notes" || h === "note");

  if (dateIdx === -1 || stepsIdx === -1) {
    return [
      {
        rowIndex: 0,
        date: "",
        steps: 0,
        notes: null,
        error: "CSV must include 'date' and 'steps' columns.",
      },
    ];
  }

  return rows.map((row, i) => {
    const rawDate = row[dateIdx] ?? "";
    const rawSteps = (row[stepsIdx] ?? "").replace(/,/g, "");
    const notes = notesIdx >= 0 ? row[notesIdx] || null : null;

    if (!isValidDateString(rawDate)) {
      return { rowIndex: i + 2, date: rawDate, steps: 0, notes, error: `Invalid date "${rawDate}" (use YYYY-MM-DD)` };
    }
    const parsedSteps = Number(rawSteps);
    if (!Number.isInteger(parsedSteps) || parsedSteps < 0 || parsedSteps > 250000) {
      return { rowIndex: i + 2, date: rawDate, steps: 0, notes, error: `Invalid integer step count "${rawSteps}"` };
    }
    return { rowIndex: i + 2, date: rawDate, steps: parsedSteps, notes };
  });
}

export interface ParsedRunImportRow {
  rowIndex: number;
  date: string;
  run_type: string;
  distance_m: number;
  elapsed_time_s: number;
  external_id: string | null;
  notes: string | null;
  error?: string;
}

const VALID_RUN_TYPES = new Set([
  "easy",
  "long",
  "threshold",
  "intervals",
  "tempo",
  "recovery",
  "race",
  "time_trial",
  "other",
]);

export function parseRunsCsv(text: string): ParsedRunImportRow[] {
  const { headers, rows } = parseCsvRows(text);
  const dateIdx = headers.findIndex((h) => h === "date");
  const typeIdx = headers.findIndex((h) => h === "run_type" || h === "type");
  const distKmIdx = headers.findIndex((h) => h === "distance_km" || h === "distance");
  const distMIdx = headers.findIndex((h) => h === "distance_m");
  const durIdx = headers.findIndex((h) => h === "duration" || h === "elapsed_time" || h === "time");
  const durSIdx = headers.findIndex((h) => h === "elapsed_time_s" || h === "duration_s");
  const extIdx = headers.findIndex((h) => h === "external_id" || h === "id");
  const notesIdx = headers.findIndex((h) => h === "notes" || h === "note");

  if (dateIdx === -1 || (distKmIdx === -1 && distMIdx === -1) || (durIdx === -1 && durSIdx === -1)) {
    return [
      {
        rowIndex: 0,
        date: "",
        run_type: "other",
        distance_m: 0,
        elapsed_time_s: 0,
        external_id: null,
        notes: null,
        error: "CSV must include 'date', 'distance_km' (or 'distance_m'), and 'duration' (or 'elapsed_time_s').",
      },
    ];
  }

  return rows.map((row, i) => {
    const rawDate = row[dateIdx] ?? "";
    const rawType = (typeIdx >= 0 ? row[typeIdx] : "other")?.toLowerCase().trim() || "other";
    const runType = VALID_RUN_TYPES.has(rawType) ? rawType : "other";
    const externalId = extIdx >= 0 ? row[extIdx] || null : null;
    const notes = notesIdx >= 0 ? row[notesIdx] || null : null;

    if (!isValidDateString(rawDate)) {
      return { rowIndex: i + 2, date: rawDate, run_type: runType, distance_m: 0, elapsed_time_s: 0, external_id: externalId, notes, error: `Invalid date "${rawDate}"` };
    }

    let distanceM = 0;
    if (distMIdx >= 0 && row[distMIdx]) {
      distanceM = Math.round(Number(row[distMIdx]));
    } else if (distKmIdx >= 0 && row[distKmIdx]) {
      distanceM = Math.round(Number(row[distKmIdx]) * 1000);
    }
    if (!Number.isFinite(distanceM) || distanceM <= 0 || distanceM > 500000) {
      return { rowIndex: i + 2, date: rawDate, run_type: runType, distance_m: 0, elapsed_time_s: 0, external_id: externalId, notes, error: "Distance must be positive (> 0 km)" };
    }

    let elapsedS: number | null = null;
    if (durSIdx >= 0 && row[durSIdx]) {
      const n = Number(row[durSIdx]);
      elapsedS = Number.isInteger(n) && n > 0 ? n : null;
    } else if (durIdx >= 0 && row[durIdx]) {
      elapsedS = parseDurationToSeconds(row[durIdx]!);
    }
    if (!elapsedS || elapsedS <= 0) {
      return { rowIndex: i + 2, date: rawDate, run_type: runType, distance_m: distanceM, elapsed_time_s: 0, external_id: externalId, notes, error: "Duration must be positive (hh:mm:ss, mm:ss, or seconds)" };
    }

    return {
      rowIndex: i + 2,
      date: rawDate,
      run_type: runType,
      distance_m: distanceM,
      elapsed_time_s: elapsedS,
      external_id: externalId,
      notes,
    };
  });
}
