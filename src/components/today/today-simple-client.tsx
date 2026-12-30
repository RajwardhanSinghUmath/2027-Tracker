"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Check,
  Dumbbell,
  Activity,
  BookOpen,
  Scale,
  Trophy,
  ArrowRight,
  CalendarDays,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { addDays, formatDisplayDate } from "@/lib/dates";
import { summarizeWeekChecklist, type WeeklySessionItem } from "@/lib/domain/weekly";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, NativeSelect } from "@/components/ui/input";
import { Badge, ProgressBar } from "@/components/ui/badge";
import { SyncBadge, type SyncState } from "@/components/ui/sync-badge";

export function TodaySimpleClient({
  userId,
  todayStr,
  selectedDate,
  weekStart,
  weekEnd,
  weekDates,
  initialSessions,
  initialStudyHours,
  initialStudyNotes,
  initialWeekStudyHours,
  initialWeightKg,
  latestWeight,
}: {
  userId: string;
  todayStr: string;
  selectedDate: string;
  weekStart: string;
  weekEnd: string;
  weekDates: string[];
  initialSessions: WeeklySessionItem[];
  initialStudyHours: number | null;
  initialStudyNotes: string;
  initialWeekStudyHours: number;
  initialWeightKg: number | null;
  latestWeight: { date: string; weight_kg: number } | null;
}) {
  const router = useRouter();
  const [sessions, setSessions] = React.useState<WeeklySessionItem[]>(initialSessions);
  const [studyInput, setStudyInput] = React.useState(
    initialStudyHours !== null ? String(initialStudyHours) : ""
  );
  const [savedStudy, setSavedStudy] = React.useState<number | null>(initialStudyHours);
  const [weekStudy, setWeekStudy] = React.useState(initialWeekStudyHours);
  const [studyNotes, setStudyNotes] = React.useState(initialStudyNotes);
  const [weightInput, setWeightInput] = React.useState(
    initialWeightKg !== null ? String(initialWeightKg) : ""
  );
  const [savedWeight, setSavedWeight] = React.useState<number | null>(initialWeightKg);
  const [syncState, setSyncState] = React.useState<SyncState>("idle");
  const [syncMsg, setSyncMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    setSessions(initialSessions);
    setStudyInput(initialStudyHours !== null ? String(initialStudyHours) : "");
    setSavedStudy(initialStudyHours);
    setStudyNotes(initialStudyNotes);
    setWeekStudy(initialWeekStudyHours);
    setWeightInput(initialWeightKg !== null ? String(initialWeightKg) : "");
    setSavedWeight(initialWeightKg);
    setSyncState("idle");
  }, [selectedDate, initialSessions, initialStudyHours, initialStudyNotes, initialWeekStudyHours, initialWeightKg]);

  const todaySessions = sessions.filter((s) => s.scheduled_date === selectedDate);
  const pendingOtherDays = sessions.filter(
    (s) => s.scheduled_date !== selectedDate && s.status === "pending"
  );
  const summary = summarizeWeekChecklist(sessions);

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
    setSyncMsg("Saved");
    router.refresh();
  }

  async function toggleDone(item: WeeklySessionItem) {
    const nextDone = item.status !== "done";
    await updateSession(item.id, {
      status: nextDone ? "done" : "pending",
      completed_date: nextDone ? selectedDate : null,
    });
  }

  async function saveStudyHours(e: React.FormEvent) {
    e.preventDefault();
    const hrs = Number(studyInput.trim());
    if (!Number.isFinite(hrs) || hrs < 0 || hrs > 24) {
      setSyncState("error");
      setSyncMsg("Enter hours between 0 and 24");
      return;
    }
    setSyncState("syncing");
    const supabase = createClient();
    const { error } = await supabase.from("daily_study_logs").upsert(
      {
        user_id: userId,
        date: selectedDate,
        hours: Math.round(hrs * 100) / 100,
        notes: studyNotes.trim() || null,
      },
      { onConflict: "user_id,date" }
    );
    if (error) {
      setSyncState("error");
      setSyncMsg(error.message);
      return;
    }
    const delta = hrs - (savedStudy ?? 0);
    setSavedStudy(hrs);
    setWeekStudy((prev) => Math.round((prev + delta) * 100) / 100);
    setSyncState("saved");
    setSyncMsg("Study hours saved");
    router.refresh();
  }

  async function saveWeight(e: React.FormEvent) {
    e.preventDefault();
    const w = Number(weightInput.trim());
    if (!Number.isFinite(w) || w < 15 || w > 400) {
      setSyncState("error");
      setSyncMsg("Enter valid weight (kg)");
      return;
    }
    setSyncState("syncing");
    const supabase = createClient();
    const { error } = await supabase.from("body_measurements").upsert(
      {
        user_id: userId,
        date: selectedDate,
        weight_kg: w,
        measured_at: new Date().toISOString(),
      },
      { onConflict: "user_id,date" }
    );
    if (error) {
      setSyncState("error");
      setSyncMsg(error.message);
      return;
    }
    setSavedWeight(w);
    setSyncState("saved");
    setSyncMsg("Weight saved");
    router.refresh();
  }

  return (
    <div className="space-y-5">
      {/* Header + Date selector */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
              {selectedDate === todayStr ? "Today" : formatDisplayDate(selectedDate, { weekday: "long" })}
            </h1>
            <SyncBadge state={syncState} message={syncMsg} />
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            {formatDisplayDate(selectedDate, {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="icon"
            aria-label="Previous day"
            onClick={() => router.push(`/today?date=${addDays(selectedDate, -1)}`)}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && router.push(`/today?date=${e.target.value}`)}
            className="w-[146px] tabular-nums"
          />
          <Button
            variant="outline"
            size="icon"
            aria-label="Next day"
            onClick={() => router.push(`/today?date=${addDays(selectedDate, 1)}`)}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          {selectedDate !== todayStr && (
            <Button variant="secondary" size="sm" onClick={() => router.push(`/today?date=${todayStr}`)}>
              Today
            </Button>
          )}
        </div>
      </div>

      {/* Week progress strip */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <CalendarDays className="h-4 w-4 text-primary" />
            <span>Week ({weekStart.slice(5)} – {weekEnd.slice(5)})</span>
          </div>
          <Link href={`/weekly?week=${weekStart}`} className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1">
            Full weekly board <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium flex items-center gap-1.5">
                <Dumbbell className="h-3.5 w-3.5 text-muted-foreground" /> PPLPP Lifts
              </span>
              <Badge variant={summary.allLiftsDone ? "success" : "outline"} className="tabular-nums">
                {summary.liftsDone}/{summary.liftsTotal}
              </Badge>
            </div>
            <ProgressBar
              value={summary.liftsDone}
              max={summary.liftsTotal}
              barClassName={summary.allLiftsDone ? "bg-success" : "bg-primary"}
            />
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {sessions.filter((s) => s.kind === "lift").map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => toggleDone(s)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer transition-colors",
                    s.status === "done"
                      ? "border-success/40 bg-success/12 text-success"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  )}
                >
                  {s.status === "done" && <Check className="h-3 w-3" />}
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-muted-foreground" /> Priority Runs
              </span>
              <Badge variant={summary.allRunsDone ? "success" : "outline"} className="tabular-nums">
                {summary.runsDone}/{summary.runsTotal}
              </Badge>
            </div>
            <ProgressBar
              value={summary.runsDone}
              max={summary.runsTotal}
              barClassName={summary.allRunsDone ? "bg-success" : "bg-primary"}
            />
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {sessions.filter((s) => s.kind === "run").map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => toggleDone(s)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer transition-colors",
                    s.status === "done"
                      ? "border-success/40 bg-success/12 text-success"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  )}
                >
                  {s.status === "done" && <Check className="h-3 w-3" />}
                  {s.label.replace(" Run", "")}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* Today's sessions checklist */}
      <Card>
        <CardHeader>
          <CardTitle>Scheduled for {selectedDate === todayStr ? "today" : formatDisplayDate(selectedDate, { weekday: "short", day: "numeric", month: "short" })}</CardTitle>
          <CardDescription>
            Check off sessions you hit in Hevy / Strava, or move any session to another day this week.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {todaySessions.length === 0 ? (
            <p className="text-xs text-muted-foreground py-2">
              Rest day — nothing scheduled here. You can pull in a missed session below if needed.
            </p>
          ) : (
            <ul className="space-y-2">
              {todaySessions.map((item) => {
                const done = item.status === "done";
                return (
                  <li
                    key={item.id}
                    className={cn(
                      "flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between",
                      done ? "border-success/40 bg-success/8" : "border-border"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => toggleDone(item)}
                      className="flex items-center gap-3 text-left flex-1 cursor-pointer"
                    >
                      <span
                        className={cn(
                          "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border",
                          done ? "border-success bg-success text-white" : "border-border bg-card"
                        )}
                      >
                        {done && <Check className="h-3.5 w-3.5" />}
                      </span>
                      <div>
                        <div className={cn("text-sm font-semibold", done && "line-through text-muted-foreground")}>
                          {item.label}
                        </div>
                        <div className="text-[11px] text-muted-foreground capitalize">
                          {item.kind === "lift" ? "Strength (Hevy)" : "Run (Strava)"}
                          {item.status === "skipped" ? " · Skipped" : ""}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <NativeSelect
                        aria-label={`Move ${item.label} to another day`}
                        className="h-8 text-xs w-[124px]"
                        value={item.scheduled_date}
                        onChange={(e) =>
                          updateSession(item.id, { scheduled_date: e.target.value })
                        }
                      >
                        {weekDates.map((d) => (
                          <option key={d} value={d}>
                            {formatDisplayDate(d, { weekday: "short", day: "numeric" })}
                          </option>
                        ))}
                      </NativeSelect>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 text-xs"
                        onClick={() =>
                          updateSession(item.id, {
                            status: item.status === "skipped" ? "pending" : "skipped",
                          })
                        }
                      >
                        {item.status === "skipped" ? "Undo skip" : "Skip"}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {pendingOtherDays.length > 0 && (
            <div className="pt-2 border-t border-border">
              <div className="text-[11px] font-medium text-muted-foreground mb-2">
                Missed or moved from another day? Pull it into {formatDisplayDate(selectedDate, { weekday: "short" })}:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {pendingOtherDays.map((s) => (
                  <Button
                    key={s.id}
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => updateSession(s.id, { scheduled_date: selectedDate })}
                  >
                    + {s.label} ({formatDisplayDate(s.scheduled_date, { weekday: "short" })})
                  </Button>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Study hours + Optional weight */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-primary" />
                Study hours
              </span>
              <Badge variant="outline" className="tabular-nums">
                {weekStudy}h this wk
              </Badge>
            </CardTitle>
            <CardDescription>Total focused hours studied on this date.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveStudyHours} className="space-y-2.5">
              <div className="flex gap-2">
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.25"
                  min="0"
                  max="24"
                  placeholder="e.g. 4.5"
                  value={studyInput}
                  onChange={(e) => setStudyInput(e.target.value)}
                  className="tabular-nums"
                />
                <Button type="submit">
                  {savedStudy !== null ? "Update" : "Save"}
                </Button>
              </div>
              <Input
                placeholder="Optional short note"
                value={studyNotes}
                onChange={(e) => setStudyNotes(e.target.value)}
              />
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Scale className="h-4 w-4 text-primary" />
                Body weight <span className="text-[11px] font-normal text-muted-foreground">(optional)</span>
              </span>
              <Link href="/prs" className="inline-flex items-center gap-1 text-xs font-normal text-primary hover:underline">
                <Trophy className="h-3 w-3" /> Log PRs
              </Link>
            </CardTitle>
            <CardDescription>
              {latestWeight
                ? `Latest: ${latestWeight.weight_kg} kg (${latestWeight.date}) · Target 70 kg`
                : "Log anytime — not required every day."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveWeight} className="flex gap-2">
              <Input
                type="number"
                inputMode="decimal"
                step="0.05"
                min="15"
                max="400"
                placeholder="Weight (kg)"
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                className="tabular-nums"
              />
              <Button type="submit" variant="secondary">
                {savedWeight !== null ? "Update" : "Save"}
              </Button>
            </form>
            <p className="text-[11px] text-muted-foreground mt-2">
              PRs (Bench, Squat, Deadlift, 5K, 10K, HM, Marathon) can be logged anytime under{" "}
              <Link href="/prs" className="text-primary hover:underline">
                PRs & Weight
              </Link>
              .
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
