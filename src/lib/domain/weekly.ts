// Default Mon–Sun PPLPP + 3 Priority Runs weekly template & helpers.
import { addDays } from "../dates";

export interface WeeklySessionItem {
  id: string;
  week_start: string;
  kind: "lift" | "run";
  session_key: string;
  label: string;
  scheduled_date: string;
  status: "pending" | "done" | "skipped";
  completed_date: string | null;
  notes: string | null;
}

export interface DefaultSessionDef {
  kind: "lift" | "run";
  session_key: string;
  label: string;
  offsetDays: number; // 0 = Monday .. 6 = Sunday
}

export const DEFAULT_WEEKLY_SESSIONS: DefaultSessionDef[] = [
  { kind: "lift", session_key: "push_1", label: "Push", offsetDays: 0 }, // Mon
  { kind: "lift", session_key: "pull_1", label: "Pull", offsetDays: 1 }, // Tue
  { kind: "lift", session_key: "legs", label: "Legs", offsetDays: 2 }, // Wed
  { kind: "lift", session_key: "push_2", label: "Push", offsetDays: 3 }, // Thu
  { kind: "lift", session_key: "pull_2", label: "Pull", offsetDays: 4 }, // Fri
  { kind: "run", session_key: "threshold", label: "Threshold Run", offsetDays: 0 }, // Mon
  { kind: "run", session_key: "intervals", label: "Intervals Run", offsetDays: 3 }, // Thu
  { kind: "run", session_key: "long", label: "Long Run", offsetDays: 6 }, // Sun
];

export function buildDefaultWeekRows(userId: string, weekStart: string) {
  return DEFAULT_WEEKLY_SESSIONS.map((def) => ({
    user_id: userId,
    week_start: weekStart,
    kind: def.kind,
    session_key: def.session_key,
    label: def.label,
    scheduled_date: addDays(weekStart, def.offsetDays),
    status: "pending" as const,
  }));
}

export function summarizeWeekChecklist(items: WeeklySessionItem[]) {
  const lifts = items.filter((i) => i.kind === "lift");
  const runs = items.filter((i) => i.kind === "run");
  const liftsDone = lifts.filter((i) => i.status === "done").length;
  const runsDone = runs.filter((i) => i.status === "done").length;
  return {
    liftsDone,
    liftsTotal: lifts.length,
    runsDone,
    runsTotal: runs.length,
    allLiftsDone: lifts.length > 0 && liftsDone === lifts.length,
    allRunsDone: runs.length > 0 && runsDone === runs.length,
  };
}
