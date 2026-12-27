// Pure, timezone-safe date utilities for Asia/Kolkata (default) and Monday–Sunday weeks.
// Calendar dates are always represented as 'YYYY-MM-DD' strings to avoid UTC off-by-one bugs.

export const DEFAULT_TIMEZONE = "Asia/Kolkata";

export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  if (y === undefined || m === undefined || d === undefined) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Returns today's calendar date (YYYY-MM-DD) in the specified IANA timezone.
 */
export function getLocalDateString(
  date: Date = new Date(),
  timeZone: string = DEFAULT_TIMEZONE
): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date);
}

/**
 * Parses a YYYY-MM-DD date string into a UTC midnight Date for pure calendar arithmetic.
 */
export function parseCalendarDate(dateStr: string): Date {
  if (!isValidDateString(dateStr)) {
    throw new Error(`Invalid calendar date: ${dateStr}`);
  }
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!));
}

export function formatCalendarDateUTC(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr: string, days: number): string {
  const dt = parseCalendarDate(dateStr);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatCalendarDateUTC(dt);
}

/**
 * Returns ISO day of week: Monday = 1 ... Sunday = 7.
 */
export function getIsoDayOfWeek(dateStr: string): 1 | 2 | 3 | 4 | 5 | 6 | 7 {
  const day = parseCalendarDate(dateStr).getUTCDay();
  return (day === 0 ? 7 : day) as 1 | 2 | 3 | 4 | 5 | 6 | 7;
}

export const DAY_NAMES: Record<number, string> = {
  1: "Monday",
  2: "Tuesday",
  3: "Wednesday",
  4: "Thursday",
  5: "Friday",
  6: "Saturday",
  7: "Sunday",
};

export const DAY_SHORT_NAMES: Record<number, string> = {
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
  6: "Sat",
  7: "Sun",
};

/**
 * Returns the Monday–Sunday week range containing dateStr.
 */
export function getWeekBounds(dateStr: string): {
  weekStart: string;
  weekEnd: string;
  dates: string[];
} {
  const dow = getIsoDayOfWeek(dateStr);
  const weekStart = addDays(dateStr, -(dow - 1));
  const dates: string[] = [];
  for (let i = 0; i < 7; i++) {
    dates.push(addDays(weekStart, i));
  }
  return { weekStart, weekEnd: dates[6]!, dates };
}

export function enumerateDates(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  let cur = startDate;
  while (cur <= endDate) {
    dates.push(cur);
    cur = addDays(cur, 1);
  }
  return dates;
}

export function daysBetweenInclusive(startDate: string, endDate: string): number {
  const a = parseCalendarDate(startDate).getTime();
  const b = parseCalendarDate(endDate).getTime();
  if (b < a) return 0;
  return Math.floor((b - a) / 86_400_000) + 1;
}

export function getMonthBounds(year: number, month: number): {
  startDate: string;
  endDate: string;
  daysInMonth: number;
} {
  const startDate = `${year}-${String(month).padStart(2, "0")}-01`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const endDate = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  return { startDate, endDate, daysInMonth: lastDay };
}

export function getYearBounds(year: number): {
  startDate: string;
  endDate: string;
  daysInYear: number;
} {
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return {
    startDate: `${year}-01-01`,
    endDate: `${year}-12-31`,
    daysInYear: isLeap ? 366 : 365,
  };
}

export function isDateInYear(dateStr: string, year: number): boolean {
  return dateStr >= `${year}-01-01` && dateStr <= `${year}-12-31`;
}

export function clampDateRangeToYear(
  startDate: string,
  endDate: string,
  year: number
): { startDate: string; endDate: string; isPartial: boolean } | null {
  const yearBounds = getYearBounds(year);
  const clampedStart = startDate < yearBounds.startDate ? yearBounds.startDate : startDate;
  const clampedEnd = endDate > yearBounds.endDate ? yearBounds.endDate : endDate;
  if (clampedStart > clampedEnd) return null;
  const isPartial = clampedStart !== startDate || clampedEnd !== endDate;
  return { startDate: clampedStart, endDate: clampedEnd, isPartial };
}

/**
 * Formats a YYYY-MM-DD calendar date in human-readable form without shifting timezone.
 */
export function formatDisplayDate(
  dateStr: string,
  options: Intl.DateTimeFormatOptions = {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }
): string {
  const dt = parseCalendarDate(dateStr);
  return new Intl.DateTimeFormat("en-IN", {
    ...options,
    timeZone: "UTC",
  }).format(dt);
}

/**
 * Formats a UTC ISO timestamp in the user's display timezone (default Asia/Kolkata).
 */
export function formatTimestampLocal(
  iso: string,
  timeZone: string = DEFAULT_TIMEZONE
): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(dt);
}

/**
 * Formats duration in integer seconds to hh:mm:ss or mm:ss.
 */
export function formatDuration(seconds: number | null | undefined, forceHours = false): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "—";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0 || forceHours) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * Parses "hh:mm:ss" or "mm:ss" into integer seconds. Returns null if invalid.
 */
export function parseDurationToSeconds(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const parts = trimmed.split(":").map((p) => p.trim());
  if (parts.some((p) => !/^\d+$/.test(p))) return null;
  if (parts.length === 2) {
    const [m, s] = parts.map(Number);
    if (m === undefined || s === undefined || s >= 60) return null;
    const total = m * 60 + s;
    return total > 0 ? total : null;
  }
  if (parts.length === 3) {
    const [h, m, s] = parts.map(Number);
    if (h === undefined || m === undefined || s === undefined || m >= 60 || s >= 60) return null;
    const total = h * 3600 + m * 60 + s;
    return total > 0 ? total : null;
  }
  return null;
}

export function formatHoursMinutes(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0m";
  const totalMin = Math.round(seconds / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}
