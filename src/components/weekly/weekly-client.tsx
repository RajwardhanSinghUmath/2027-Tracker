"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Check, RotateCcw, Dumbbell, Activity, BookOpen } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { addDays, formatDisplayDate } from "@/lib/dates";
import { buildDefaultWeekRows, summarizeWeekChecklist, type WeeklySessionItem } from "@/lib/domain/weekly";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/input";
import { Badge, ProgressBar } from "@/components/ui/badge";
import { SyncBadge, type SyncState } from "@/components/ui/sync-badge";

export function WeeklyClient({
  userId,
  todayStr,
  weekStart,
  weekEnd,
  weekDates,
  initialSessions,
  studyByDate,
}: {
  userId: string;
  todayStr: string;
  weekStart: string;
  weekEnd: string;
  weekDates: string[];
  initialSessions: WeeklySessionItem[];
  studyByDate: Record<string, number>;
}) {
  const router = useRouter();
  const [sessions, setSessions] = React.useState<WeeklySessionItem[]>(initialSessions);
  const [syncState, setSyncState] = React.useState<SyncState>("idle");
  const [syncMsg, setSyncMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    setSessions(initialSessions);
    setSyncState("idle");
  }, [weekStart, initialSessions]);

  const summary = summarizeWeekChecklist(sessions);
  const totalStudyHours = Object.values(studyByDate).reduce((a, b) => a + b, 0);

  async function updateSession(id: string, patch: Partial<WeeklySessionItem>) {
    setSyncState("syncing");
    const supabase = createClient();
    const { data, error } = await supabase
      .from("weekly_session_items")
      .update(patch)
      .eq("id", id)
      .eq("user_id", userId)
      .select()
      .single();
    if (error) {
      setSyncState("error");
      setSyncMsg(error.message);
      return;
    }
    setSessions((prev) => prev.map((s) => (s.id === id ? (data as WeeklySessionItem) : s)));
    setSyncState("saved");
    setSyncMsg("Updated");
    router.refresh();
  }

  async function toggleDone(item: WeeklySessionItem) {
    const nextDone = item.status !== "done";
    await updateSession(item.id, {
      status: nextDone ? "done" : "pending",
      completed_date: nextDone ? item.scheduled_date : null,
    });
  }

  async function resetWeekDays() {
    if (!window.confirm("Reset this week's sessions back to the default Mon–Sun PPLPP schedule? Completed checkmarks will stay intact.")) {
      return;
    }
    setSyncState("syncing");
    const defaults = buildDefaultWeekRows(userId, weekStart);
    const supabase = createClient();
    for (const def of defaults) {
      await supabase
        .from("weekly_session_items")
        .update({ scheduled_date: def.scheduled_date })
        .eq("user_id", userId)
        .eq("week_start", weekStart)
        .eq("session_key", def.session_key);
    }
    setSessions((prev) =>
      prev.map((s) => {
        const def = defaults.find((d) => d.session_key === s.session_key);
        return def ? { ...s, scheduled_date: def.scheduled_date } : s;
      })
    );
    setSyncState("saved");
    setSyncMsg("Schedule reset");
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Weekly Checklist</h1>
            <SyncBadge state={syncState} message={syncMsg} />
          </div>
          <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
            {weekStart} to {weekEnd} (Mon–Sun) · Move any session to any day without affecting other weeks.
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <Button variant="outline" size="icon" asChild aria-label="Previous week">
            <Link href={`/weekly?week=${addDays(weekStart, -7)}`}>
              <ChevronLeft className="h-4 w-4" />
            </Link>
          </Button>
          <Button variant="secondary" size="sm" asChild>
            <Link href={`/weekly?week=${todayStr}`}>This week</Link>
          </Button>
          <Button variant="outline" size="icon" asChild aria-label="Next week">
            <Link href={`/weekly?week=${addDays(weekStart, 7)}`}>
              <ChevronRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button variant="ghost" size="sm" onClick={resetWeekDays}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset days
          </Button>
        </div>
      </div>

      {/* Weekly Completion Checkboxes Summary */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="flex items-center gap-1.5">
              <Dumbbell className="h-4 w-4 text-primary" /> PPLPP Complete
            </span>
            <Badge variant={summary.allLiftsDone ? "success" : "outline"} className="tabular-nums">
              {summary.liftsDone} / {summary.liftsTotal}
            </Badge>
          </div>
          <ProgressBar
            value={summary.liftsDone}
            max={summary.liftsTotal}
            barClassName={summary.allLiftsDone ? "bg-success" : "bg-primary"}
          />
          <p className="text-[11px] text-muted-foreground">
            {summary.allLiftsDone ? "All 5 workouts hit this week." : `${summary.liftsTotal - summary.liftsDone} lift(s) remaining.`}
          </p>
        </Card>

        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="flex items-center gap-1.5">
              <Activity className="h-4 w-4 text-primary" /> Runs Complete
            </span>
            <Badge variant={summary.allRunsDone ? "success" : "outline"} className="tabular-nums">
              {summary.runsDone} / {summary.runsTotal}
            </Badge>
          </div>
          <ProgressBar
            value={summary.runsDone}
            max={summary.runsTotal}
            barClassName={summary.allRunsDone ? "bg-success" : "bg-primary"}
          />
          <p className="text-[11px] text-muted-foreground">
            {summary.allRunsDone ? "All 3 priority runs hit this week." : `${summary.runsTotal - summary.runsDone} run(s) remaining.`}
          </p>
        </Card>

        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="flex items-center gap-1.5">
              <BookOpen className="h-4 w-4 text-primary" /> Study Hours
            </span>
            <span className="text-sm font-semibold tabular-nums">
              {Math.round(totalStudyHours * 100) / 100} h
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground">
            {Object.keys(studyByDate).length} day(s) logged this week.
          </p>
        </Card>
      </div>

      {/* Quick Session Reassign Table (All 8 sessions) */}
      <Card>
        <CardHeader>
          <CardTitle>Week checklist & rescheduler</CardTitle>
          <CardDescription>
            Missed Tuesday&apos;s Pull? Change its day dropdown to Wednesday and check it off when done.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {sessions.map((item) => {
              const done = item.status === "done";
              return (
                <div
                  key={item.id}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-lg border p-2.5",
                    done ? "border-success/40 bg-success/8" : "border-border"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => toggleDone(item)}
                    className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <span
                      className={cn(
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border",
                        done ? "border-success bg-success text-white" : "border-border bg-card"
                      )}
                    >
                      {done && <Check className="h-3.5 w-3.5" />}
                    </span>
                    <div className="min-w-0">
                      <div className={cn("text-sm font-medium truncate", done && "line-through text-muted-foreground")}>
                        {item.label}
                      </div>
                      <div className="text-[10px] text-muted-foreground capitalize">
                        {item.kind === "lift" ? "Lift" : "Run"}
                        {item.status === "skipped" ? " · Skipped" : ""}
                      </div>
                    </div>
                  </button>
                  <NativeSelect
                    className="h-8 text-xs w-[112px] shrink-0"
                    value={item.scheduled_date}
                    onChange={(e) => updateSession(item.id, { scheduled_date: e.target.value })}
                  >
                    {weekDates.map((d) => (
                      <option key={d} value={d}>
                        {formatDisplayDate(d, { weekday: "short", day: "numeric" })}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Mon–Sun Day-by-Day Board */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {weekDates.map((d) => {
          const dayItems = sessions.filter((s) => s.scheduled_date === d);
          const isToday = d === todayStr;
          const hrs = studyByDate[d];
          return (
            <Card key={d} className={cn("p-3.5 space-y-2.5", isToday && "border-primary/60")}>
              <div className="flex items-center justify-between gap-2">
                <Link href={`/today?date=${d}`} className="text-xs font-semibold hover:text-primary">
                  {formatDisplayDate(d, { weekday: "long", day: "numeric", month: "short" })}
                </Link>
                {isToday && <Badge variant="primary">Today</Badge>}
              </div>

              {dayItems.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">Rest day</p>
              ) : (
                <ul className="space-y-1.5">
                  {dayItems.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => toggleDone(item)}
                        className={cn(
                          "w-full flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs cursor-pointer text-left",
                          item.status === "done"
                            ? "border-success/40 bg-success/10 text-success"
                            : item.status === "skipped"
                            ? "border-warning/40 bg-warning/10 text-warning"
                            : "border-border hover:bg-muted"
                        )}
                      >
                        <span
                          className={cn(
                            "h-3.5 w-3.5 rounded border flex items-center justify-center shrink-0",
                            item.status === "done" ? "border-success bg-success text-white" : "border-current"
                          )}
                        >
                          {item.status === "done" && <Check className="h-2.5 w-2.5" />}
                        </span>
                        <span className={cn("font-medium truncate", item.status === "done" && "line-through")}>
                          {item.label}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="pt-1 border-t border-border flex items-center justify-between text-[11px] text-muted-foreground">
                <span>Study</span>
                <Link href={`/today?date=${d}`} className="tabular-nums font-medium text-foreground hover:text-primary">
                  {hrs !== undefined ? `${hrs} h` : "—"}
                </Link>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
