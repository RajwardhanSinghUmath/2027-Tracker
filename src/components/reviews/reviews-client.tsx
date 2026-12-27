"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Printer, Save } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { addDays, formatDuration, formatHoursMinutes } from "@/lib/dates";
import { formatWeight, type MainLiftTargetEvaluation } from "@/lib/domain/strength";
import type { AnnualRunningSummary, RaceGoalEvaluation } from "@/lib/domain/running";
import type { PeriodStepSummary } from "@/lib/domain/steps";
import type { WeightPeriodSummary } from "@/lib/domain/body";
import { formatNumber, formatSignedNumber, cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea, FieldLabel } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { SyncBadge, type SyncState } from "@/components/ui/sync-badge";

export function ReviewsClient(props: {
  userId: string;
  initialTab: string;
  goalYear: number;
  todayStr: string;
  weekStart: string;
  weekEnd: string;
  monthStr: string;
  monthYear: number;
  monthNum: number;
  weeklyData: {
    steps: PeriodStepSummary;
    runCount: number;
    runKm: number;
    longestRunKm: number;
    workoutCount: number;
    avgWeightKg: number | null;
    prevAvgWeightKg: number | null;
    careerSeconds: number;
    careerSessions: number;
    note: { went_well: string | null; did_not_go_well: string | null; change_next_week: string | null; recovery_notes: string | null } | null;
  };
  monthlyData: {
    steps: PeriodStepSummary;
    runCount: number;
    runKm: number;
    workoutCount: number;
    careerSeconds: number;
    note: { notes: string | null; next_month_focus: string | null } | null;
  };
  yearlyData: {
    steps: PeriodStepSummary;
    annualRun: AnnualRunningSummary;
    raceGoals: RaceGoalEvaluation[];
    liftTargets: MainLiftTargetEvaluation[];
    weight: WeightPeriodSummary;
    workoutCount: number;
    careerSeconds: number;
    completedTasks: number;
    completedTrips: number;
    completedSwim: number;
    totalSwim: number;
  };
}) {
  const { userId, goalYear, weekStart, weekEnd, monthStr, monthYear, monthNum, weeklyData, monthlyData, yearlyData } = props;
  const [tab, setTab] = React.useState<"weekly" | "monthly" | "yearly">(
    props.initialTab === "monthly" || props.initialTab === "yearly" ? props.initialTab : "weekly"
  );
  const [syncState, setSyncState] = React.useState<SyncState>("idle");
  const [syncMsg, setSyncMsg] = React.useState<string | null>(null);

  // Weekly manual fields
  const [wentWell, setWentWell] = React.useState(weeklyData.note?.went_well ?? "");
  const [didNotGoWell, setDidNotGoWell] = React.useState(weeklyData.note?.did_not_go_well ?? "");
  const [changeNext, setChangeNext] = React.useState(weeklyData.note?.change_next_week ?? "");
  const [recoveryNotes, setRecoveryNotes] = React.useState(weeklyData.note?.recovery_notes ?? "");

  // Monthly manual fields
  const [monthNotes, setMonthNotes] = React.useState(monthlyData.note?.notes ?? "");
  const [monthFocus, setMonthFocus] = React.useState(monthlyData.note?.next_month_focus ?? "");

  React.useEffect(() => {
    setWentWell(weeklyData.note?.went_well ?? "");
    setDidNotGoWell(weeklyData.note?.did_not_go_well ?? "");
    setChangeNext(weeklyData.note?.change_next_week ?? "");
    setRecoveryNotes(weeklyData.note?.recovery_notes ?? "");
  }, [weekStart, weeklyData.note]);

  React.useEffect(() => {
    setMonthNotes(monthlyData.note?.notes ?? "");
    setMonthFocus(monthlyData.note?.next_month_focus ?? "");
  }, [monthStr, monthlyData.note]);

  async function saveWeeklyNote() {
    setSyncState("syncing");
    const supabase = createClient();
    const { error } = await supabase.from("weekly_reviews").upsert(
      {
        user_id: userId,
        week_start: weekStart,
        week_end: weekEnd,
        went_well: wentWell.trim() || null,
        did_not_go_well: didNotGoWell.trim() || null,
        change_next_week: changeNext.trim() || null,
        recovery_notes: recoveryNotes.trim() || null,
      },
      { onConflict: "user_id,week_start" }
    );
    if (error) {
      setSyncState("error");
      setSyncMsg(error.message);
    } else {
      setSyncState("saved");
      setSyncMsg("Weekly review saved");
    }
  }

  async function saveMonthlyNote() {
    setSyncState("syncing");
    const supabase = createClient();
    const { error } = await supabase.from("monthly_reviews").upsert(
      {
        user_id: userId,
        year: monthYear,
        month: monthNum,
        notes: monthNotes.trim() || null,
        next_month_focus: monthFocus.trim() || null,
      },
      { onConflict: "user_id,year,month" }
    );
    if (error) {
      setSyncState("error");
      setSyncMsg(error.message);
    } else {
      setSyncState("saved");
      setSyncMsg("Monthly review saved");
    }
  }

  const prevMonthDate = addDays(`${monthStr}-01`, -1).slice(0, 7);
  const nextMonthDate = addDays(`${monthStr}-28`, 5).slice(0, 7);

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Reviews</h1>
            <SyncBadge state={syncState} message={syncMsg} />
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            All metrics derived live from stored database records. Missing data is labelled explicitly.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" asChild>
            <Link href="/today">Daily history</Link>
          </Button>
          {tab === "yearly" && (
            <Button size="sm" variant="outline" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print / PDF
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="no-print flex items-center gap-1 border-b border-border pb-2">
        {(["weekly", "monthly", "yearly"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-medium capitalize cursor-pointer",
              tab === t
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {t} review
          </button>
        ))}
      </div>

      {/* WEEKLY */}
      {tab === "weekly" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold tabular-nums">
              Week: {weekStart} to {weekEnd} (Mon–Sun)
            </h2>
            <div className="flex gap-1.5">
              <Button variant="outline" size="icon" asChild>
                <Link href={`/reviews?tab=weekly&week=${addDays(weekStart, -7)}&month=${monthStr}`}>
                  <ChevronLeft className="h-4 w-4" />
                </Link>
              </Button>
              <Button variant="outline" size="icon" asChild>
                <Link href={`/reviews?tab=weekly&week=${addDays(weekStart, 7)}&month=${monthStr}`}>
                  <ChevronRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <Card className="p-3.5 text-xs">
              <div className="text-muted-foreground">Steps recorded</div>
              <div className="mt-1 text-lg font-semibold tabular-nums">{formatNumber(weeklyData.steps.recordedTotal)}</div>
              <div className="text-[10px] text-muted-foreground">
                Target {formatNumber(weeklyData.steps.periodTarget)} · {weeklyData.steps.missingDays} missing
              </div>
            </Card>
            <Card className="p-3.5 text-xs">
              <div className="text-muted-foreground">Running</div>
              <div className="mt-1 text-lg font-semibold tabular-nums">{weeklyData.runKm.toFixed(2)} km</div>
              <div className="text-[10px] text-muted-foreground">
                {weeklyData.runCount} run(s) · Long: {weeklyData.longestRunKm.toFixed(1)} km
              </div>
            </Card>
            <Card className="p-3.5 text-xs">
              <div className="text-muted-foreground">Lifting</div>
              <div className="mt-1 text-lg font-semibold tabular-nums">{weeklyData.workoutCount}</div>
              <div className="text-[10px] text-muted-foreground">Sessions logged</div>
            </Card>
            <Card className="p-3.5 text-xs">
              <div className="text-muted-foreground">Avg body weight</div>
              <div className="mt-1 text-lg font-semibold tabular-nums">
                {weeklyData.avgWeightKg !== null ? `${weeklyData.avgWeightKg} kg` : "Insufficient"}
              </div>
              <div className="text-[10px] text-muted-foreground">
                {weeklyData.prevAvgWeightKg !== null ? `Prev wk: ${weeklyData.prevAvgWeightKg} kg` : "No prior wk data"}
              </div>
            </Card>
            <Card className="p-3.5 text-xs">
              <div className="text-muted-foreground">Career focus</div>
              <div className="mt-1 text-lg font-semibold tabular-nums">{formatHoursMinutes(weeklyData.careerSeconds)}</div>
              <div className="text-[10px] text-muted-foreground">{weeklyData.careerSessions} session(s)</div>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Manual reflection</CardTitle>
              <CardDescription>Saved separately from calculated metrics.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <FieldLabel>What went well</FieldLabel>
                <Textarea value={wentWell} onChange={(e) => setWentWell(e.target.value)} />
              </div>
              <div className="space-y-1">
                <FieldLabel>What did not go well</FieldLabel>
                <Textarea value={didNotGoWell} onChange={(e) => setDidNotGoWell(e.target.value)} />
              </div>
              <div className="space-y-1">
                <FieldLabel>What to change next week</FieldLabel>
                <Textarea value={changeNext} onChange={(e) => setChangeNext(e.target.value)} />
              </div>
              <div className="space-y-1">
                <FieldLabel>Recovery / context notes (optional)</FieldLabel>
                <Textarea value={recoveryNotes} onChange={(e) => setRecoveryNotes(e.target.value)} />
              </div>
              <Button size="sm" onClick={saveWeeklyNote}>
                <Save className="h-3.5 w-3.5" /> Save weekly review
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {/* MONTHLY */}
      {tab === "monthly" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold tabular-nums">Month: {monthStr}</h2>
            <div className="flex gap-1.5">
              <Button variant="outline" size="icon" asChild>
                <Link href={`/reviews?tab=monthly&week=${weekStart}&month=${prevMonthDate}`}>
                  <ChevronLeft className="h-4 w-4" />
                </Link>
              </Button>
              <Button variant="outline" size="icon" asChild>
                <Link href={`/reviews?tab=monthly&week=${weekStart}&month=${nextMonthDate}`}>
                  <ChevronRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card className="p-3.5 text-xs">
              <div className="text-muted-foreground">Steps logged</div>
              <div className="mt-1 text-lg font-semibold tabular-nums">{formatNumber(monthlyData.steps.recordedTotal)}</div>
              <div className="text-[10px] text-muted-foreground">
                {monthlyData.steps.recordedDays}/{monthlyData.steps.calendarDays} days · Avg{" "}
                {monthlyData.steps.averagePerRecordedDay ? formatNumber(monthlyData.steps.averagePerRecordedDay) : "—"}
              </div>
            </Card>
            <Card className="p-3.5 text-xs">
              <div className="text-muted-foreground">Running distance</div>
              <div className="mt-1 text-lg font-semibold tabular-nums">{monthlyData.runKm.toFixed(2)} km</div>
              <div className="text-[10px] text-muted-foreground">{monthlyData.runCount} actual run(s)</div>
            </Card>
            <Card className="p-3.5 text-xs">
              <div className="text-muted-foreground">Lifting sessions</div>
              <div className="mt-1 text-lg font-semibold tabular-nums">{monthlyData.workoutCount}</div>
              <div className="text-[10px] text-muted-foreground">Logged in {monthStr}</div>
            </Card>
            <Card className="p-3.5 text-xs">
              <div className="text-muted-foreground">Career focus</div>
              <div className="mt-1 text-lg font-semibold tabular-nums">{formatHoursMinutes(monthlyData.careerSeconds)}</div>
              <div className="text-[10px] text-muted-foreground">Self-logged sessions</div>
            </Card>
          </div>

          <Card>
            <CardHeader><CardTitle>Month notes & next-month focus</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <FieldLabel>Month notes</FieldLabel>
                <Textarea value={monthNotes} onChange={(e) => setMonthNotes(e.target.value)} />
              </div>
              <div className="space-y-1">
                <FieldLabel>Next-month focus</FieldLabel>
                <Textarea value={monthFocus} onChange={(e) => setMonthFocus(e.target.value)} />
              </div>
              <Button size="sm" onClick={saveMonthlyNote}>
                <Save className="h-3.5 w-3.5" /> Save monthly review
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {/* YEARLY (print-friendly PDF report) */}
      {tab === "yearly" && (
        <div className="space-y-4">
          <Card className="print-card p-5 space-y-2">
            <h2 className="text-lg font-semibold">{goalYear} Year-in-Review Report</h2>
            <p className="text-xs text-muted-foreground">
              Generated live from stored PostgreSQL records. Missing or untested metrics are marked explicitly rather than estimated.
            </p>
          </Card>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Card className="print-card p-4 space-y-1.5 text-xs">
              <div className="font-semibold text-sm">Running (Target: 1,000 km)</div>
              <div className="text-2xl font-semibold tabular-nums">{yearlyData.annualRun.totalDistanceKm.toFixed(2)} km</div>
              <div className="text-muted-foreground">
                {yearlyData.annualRun.runCount} actual runs · Longest:{" "}
                {yearlyData.annualRun.longestRun ? `${(yearlyData.annualRun.longestRun.distanceM / 1000).toFixed(2)} km` : "—"}
              </div>
              <div className="pt-2 space-y-1">
                {yearlyData.raceGoals.map((rg) => (
                  <div key={rg.key} className="flex justify-between">
                    <span>{rg.label} (&lt; {rg.displayTarget})</span>
                    <span className="tabular-nums font-medium">
                      {rg.bestVerifiedTimeS ? formatDuration(rg.bestVerifiedTimeS) : "No verified result"}
                    </span>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="print-card p-4 space-y-1.5 text-xs">
              <div className="font-semibold text-sm">Steps (15,000 / day target)</div>
              <div className="text-2xl font-semibold tabular-nums">{formatNumber(yearlyData.steps.recordedTotal)}</div>
              <div className="text-muted-foreground">
                {yearlyData.steps.recordedDays}/{yearlyData.steps.calendarDays} days recorded · Avg/recorded day:{" "}
                {yearlyData.steps.averagePerRecordedDay ? formatNumber(yearlyData.steps.averagePerRecordedDay) : "—"}
              </div>
              <div className="text-muted-foreground">
                Best day: {yearlyData.steps.bestDay ? `${formatNumber(yearlyData.steps.bestDay.steps)} (${yearlyData.steps.bestDay.date})` : "—"}
              </div>
              <div className="text-muted-foreground">
                Diff vs full-year target: {formatSignedNumber(yearlyData.steps.surplusOrDeficit)} ({yearlyData.steps.missingDays} missing)
              </div>
            </Card>

            <Card className="print-card p-4 space-y-1.5 text-xs">
              <div className="font-semibold text-sm">Strength & Physique</div>
              <div>{yearlyData.workoutCount} strength workout(s) logged</div>
              <div className="space-y-1 pt-1">
                {yearlyData.liftTargets.map((l) => (
                  <div key={l.liftKey} className="flex justify-between">
                    <span>{l.label} (target {l.targetKg} kg)</span>
                    <span className="tabular-nums font-medium">
                      {l.tested1rmKg !== null ? formatWeight(l.tested1rmKg, "kg") : "Not tested"}
                      {l.estimated1rmKg !== null ? ` (~${l.estimated1rmKg} est)` : ""}
                    </span>
                  </div>
                ))}
              </div>
              <div className="pt-1 text-muted-foreground">
                Weight: {yearlyData.weight.latestWeightKg !== null ? `${yearlyData.weight.latestWeightKg} kg` : "Insufficient data"}
                {yearlyData.weight.changeFromStartKg !== null
                  ? ` (${yearlyData.weight.changeFromStartKg > 0 ? "+" : ""}${yearlyData.weight.changeFromStartKg} kg vs start)`
                  : ""}
              </div>
            </Card>

            <Card className="print-card p-4 space-y-1.5 text-xs">
              <div className="font-semibold text-sm">Career & Experiences</div>
              <div>Focused career time: <strong className="tabular-nums">{formatHoursMinutes(yearlyData.careerSeconds)}</strong></div>
              <div>Completed career tasks: <strong className="tabular-nums">{yearlyData.completedTasks}</strong></div>
              <div className="pt-1 flex items-center justify-between">
                <span>Group trips completed</span>
                <Badge variant={yearlyData.completedTrips >= 2 ? "success" : "outline"}>
                  {yearlyData.completedTrips} / 2
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span>Swimming milestones</span>
                <span className="tabular-nums font-medium">{yearlyData.completedSwim} / {yearlyData.totalSwim}</span>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
