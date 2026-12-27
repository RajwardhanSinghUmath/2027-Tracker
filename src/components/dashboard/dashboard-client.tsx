"use client";

import Link from "next/link";
import {
  Briefcase,
  Scale,
  Dumbbell,
  Activity,
  Footprints,
  Compass,
  Waves,
  ArrowRight,
  Plus,
} from "lucide-react";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { formatHoursMinutes, formatDuration } from "@/lib/dates";
import { formatWeight, type MainLiftTargetEvaluation, type WeightUnit } from "@/lib/domain/strength";
import type { AnnualRunningSummary, DistanceUnit, RaceGoalEvaluation } from "@/lib/domain/running";
import type { PeriodStepSummary } from "@/lib/domain/steps";
import type { WeightPeriodSummary } from "@/lib/domain/body";
import { getCategoryLabel } from "@/lib/domain/career";
import { formatNumber, formatSignedNumber } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, ProgressBar } from "@/components/ui/badge";
import type { CareerTaskRow } from "@/lib/types";

export function DashboardClient(props: {
  goalYear: number;
  todayStr: string;
  dailyStepTarget: number;
  distanceUnit: DistanceUnit;
  weightUnit: WeightUnit;
  weekStepSummary: PeriodStepSummary;
  last14Steps: { date: string; steps: number | null }[];
  annualRun: AnnualRunningSummary;
  monthlyRunData: { month: string; km: number }[];
  raceGoals: RaceGoalEvaluation[];
  liftTargets: MainLiftTargetEvaluation[];
  weightSummary: WeightPeriodSummary;
  weightTrend: { date: string; weight: number; ma7: number | null; hasLongGapBefore: boolean }[];
  career: {
    activeGoals: number;
    completedGoals: number;
    weekSeconds: number;
    monthSeconds: number;
    byCategory: { category: string; seconds: number; count: number }[];
  };
  upcomingTasks: CareerTaskRow[];
  trips: { completed: number; total: number };
  swimming: { status: string; completed: number; total: number };
  recentFeed: { date: string; category: string; title: string }[];
}) {
  const {
    goalYear,
    dailyStepTarget,
    weightUnit,
    weekStepSummary,
    last14Steps,
    annualRun,
    monthlyRunData,
    raceGoals,
    liftTargets,
    weightSummary,
    weightTrend,
    career,
    upcomingTasks,
    trips,
    swimming,
    recentFeed,
  } = props;

  // Break weight line across gaps > 7 days
  const weightSeries: { date: string; weight: number | null; ma7: number | null }[] = [];
  for (const p of weightTrend) {
    if (p.hasLongGapBefore) weightSeries.push({ date: "gap", weight: null, ma7: null });
    weightSeries.push({ date: p.date, weight: p.weight, ma7: p.ma7 });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            {goalYear} Dashboard
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Each life area is tracked independently — no composite score. Values come solely from saved records.
          </p>
        </div>
        <Button size="sm" asChild>
          <Link href="/today">
            <Plus className="h-3.5 w-3.5" /> Today&apos;s log
          </Link>
        </Button>
      </div>

      {/* Separate Goal Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {/* Career */}
        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold flex items-center gap-1.5">
              <Briefcase className="h-4 w-4 text-primary" /> Career
            </span>
            <Badge variant="primary">Top priority</Badge>
          </div>
          <div className="text-2xl font-semibold tabular-nums">
            {formatHoursMinutes(career.weekSeconds)}
            <span className="text-xs font-normal text-muted-foreground ml-1">this wk</span>
          </div>
          <div className="text-xs text-muted-foreground">
            {career.activeGoals} active goal(s) · {career.completedGoals} completed ·{" "}
            {formatHoursMinutes(career.monthSeconds)} this month
          </div>
          <Link href="/career" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            Manage career <ArrowRight className="h-3 w-3" />
          </Link>
        </Card>

        {/* Physique */}
        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold flex items-center gap-1.5">
              <Scale className="h-4 w-4 text-primary" /> Physique
            </span>
            <Badge variant="outline">Target 70 kg</Badge>
          </div>
          <div className="text-2xl font-semibold tabular-nums">
            {weightSummary.latestWeightKg !== null ? `${weightSummary.latestWeightKg} kg` : "No data"}
          </div>
          <div className="text-xs text-muted-foreground">
            {weightSummary.distanceToTargetKg !== null
              ? `${weightSummary.distanceToTargetKg > 0 ? "+" : ""}${weightSummary.distanceToTargetKg} kg vs 70 kg target`
              : "Log weigh-ins to track progress"}
          </div>
          <Link href="/training/body" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            View body trend <ArrowRight className="h-3 w-3" />
          </Link>
        </Card>

        {/* Running */}
        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold flex items-center gap-1.5">
              <Activity className="h-4 w-4 text-primary" /> Running ({goalYear})
            </span>
            <Badge variant="outline">{annualRun.targetKm} km</Badge>
          </div>
          <div className="text-2xl font-semibold tabular-nums">
            {annualRun.totalDistanceKm.toFixed(1)}{" "}
            <span className="text-xs font-normal text-muted-foreground">km ({annualRun.percentComplete.toFixed(1)}%)</span>
          </div>
          <ProgressBar value={annualRun.totalDistanceKm} max={annualRun.targetKm} />
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>{annualRun.runCount} actual runs</span>
            <Link href="/training/running" className="text-primary hover:underline">Open</Link>
          </div>
        </Card>

        {/* Steps */}
        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold flex items-center gap-1.5">
              <Footprints className="h-4 w-4 text-primary" /> Steps (this wk)
            </span>
            <Badge variant={weekStepSummary.missingDays > 0 ? "warning" : "success"}>
              {weekStepSummary.recordedDays}/7 days
            </Badge>
          </div>
          <div className="text-2xl font-semibold tabular-nums">
            {formatNumber(weekStepSummary.recordedTotal)}
            <span className="text-xs font-normal text-muted-foreground ml-1">/ {formatNumber(weekStepSummary.periodTarget)}</span>
          </div>
          <ProgressBar value={weekStepSummary.recordedTotal} max={weekStepSummary.periodTarget} />
          <div className="text-[11px] text-muted-foreground">
            {weekStepSummary.missingDays > 0
              ? `${weekStepSummary.missingDays} missing day(s) — partial week`
              : `Diff: ${formatSignedNumber(weekStepSummary.surplusOrDeficit)}`}
          </div>
        </Card>

        {/* Strength */}
        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold flex items-center gap-1.5">
              <Dumbbell className="h-4 w-4 text-primary" /> Strength (tested 1RM)
            </span>
            <Badge variant="outline">80 / 100 / 130</Badge>
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs pt-1">
            {liftTargets.map((l) => (
              <div key={l.liftKey}>
                <div className="text-muted-foreground">{l.label.split(" ")[0]}</div>
                <div className="font-semibold tabular-nums">
                  {l.tested1rmKg !== null ? formatWeight(l.tested1rmKg, weightUnit) : "—"}
                </div>
                {l.estimated1rmKg !== null && (
                  <div className="text-[10px] text-muted-foreground tabular-nums">
                    ~{l.estimated1rmKg} est
                  </div>
                )}
              </div>
            ))}
          </div>
          <Link href="/training/strength" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            Strength logger <ArrowRight className="h-3 w-3" />
          </Link>
        </Card>

        {/* Experiences */}
        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold flex items-center gap-1.5">
              <Compass className="h-4 w-4 text-primary" /> Experiences
            </span>
            <Badge variant="outline">{goalYear}</Badge>
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span>Group trips completed</span>
              <span className="font-semibold tabular-nums">{trips.completed} / 2</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1">
                <Waves className="h-3.5 w-3.5 text-muted-foreground" /> Swimming
              </span>
              <span className="font-semibold tabular-nums capitalize">
                {swimming.status === "paused" || swimming.status === "not_feasible"
                  ? swimming.status.replace("_", " ")
                  : `${swimming.completed}/${swimming.total}`}
              </span>
            </div>
          </div>
          <Link href="/experiences" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            Open experiences <ArrowRight className="h-3 w-3" />
          </Link>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Body weight trend</CardTitle>
            <CardDescription>Actual weigh-ins + 7-day average (kg)</CardDescription>
          </CardHeader>
          <CardContent className="h-60">
            {weightSeries.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                Insufficient data — log weigh-ins on Today or Body page.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weightSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: "var(--muted-fg)" }} />
                  <YAxis domain={["auto", "auto"]} tick={{ fontSize: 10, fill: "var(--muted-fg)" }} unit=" kg" />
                  <Tooltip contentStyle={{ backgroundColor: "var(--card)", borderColor: "var(--border)", borderRadius: "8px", fontSize: "12px" }} />
                  <ReferenceLine y={70} stroke="var(--success)" strokeDasharray="4 4" />
                  <Line type="monotone" dataKey="weight" name="Weigh-in" stroke="var(--muted-fg)" dot={{ r: 2.5 }} connectNulls={false} />
                  <Line type="monotone" dataKey="ma7" name="7d avg" stroke="var(--primary)" strokeWidth={2} dot={false} connectNulls={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Monthly running distance ({goalYear})</CardTitle>
            <CardDescription>Actual completed runs (km)</CardDescription>
          </CardHeader>
          <CardContent className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyRunData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 10, fill: "var(--muted-fg)" }} />
                <YAxis tick={{ fontSize: 10, fill: "var(--muted-fg)" }} unit=" km" />
                <Tooltip formatter={(v) => [`${Number(v).toFixed(1)} km`, "Distance"]} contentStyle={{ backgroundColor: "var(--card)", borderColor: "var(--border)", borderRadius: "8px", fontSize: "12px" }} />
                <Bar dataKey="km" fill="var(--primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Last 14 days steps</CardTitle>
            <CardDescription>Target {formatNumber(dailyStepTarget)} · Missing days blank</CardDescription>
          </CardHeader>
          <CardContent className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={last14Steps}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: "var(--muted-fg)" }} />
                <YAxis tick={{ fontSize: 10, fill: "var(--muted-fg)" }} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(v) => [v != null ? `${formatNumber(Number(v))} steps` : "Missing", "Steps"]} contentStyle={{ backgroundColor: "var(--card)", borderColor: "var(--border)", borderRadius: "8px", fontSize: "12px" }} />
                <ReferenceLine y={dailyStepTarget} stroke="var(--success)" strokeDasharray="4 4" />
                <Bar dataKey="steps" fill="var(--primary)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Career focus this month</CardTitle>
            <CardDescription>Time breakdown by category</CardDescription>
          </CardHeader>
          <CardContent className="h-60">
            {career.byCategory.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                No career sessions logged this month.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={career.byCategory.map((c) => ({ name: getCategoryLabel(c.category), hours: Math.round((c.seconds / 3600) * 10) / 10 }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--muted-fg)" }} />
                  <YAxis tick={{ fontSize: 10, fill: "var(--muted-fg)" }} unit="h" />
                  <Tooltip formatter={(v) => [`${v} hrs`, "Focused"]} contentStyle={{ backgroundColor: "var(--card)", borderColor: "var(--border)", borderRadius: "8px", fontSize: "12px" }} />
                  <Bar dataKey="hours" fill="var(--success)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Race targets strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {raceGoals.map((rg) => (
          <Card key={rg.key} className="p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold">{rg.label}</span>
              <Badge variant={rg.status === "achieved" ? "success" : rg.status === "exact_target" ? "warning" : "outline"}>
                &lt; {rg.displayTarget}
              </Badge>
            </div>
            <div className="mt-1 text-base font-semibold tabular-nums">
              {rg.bestVerifiedTimeS !== null ? formatDuration(rg.bestVerifiedTimeS) : "—"}
            </div>
            <div className="text-[10px] text-muted-foreground mt-0.5 truncate">{rg.statusText}</div>
          </Card>
        ))}
      </div>

      {/* Upcoming deadlines & recent activity */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Upcoming career deadlines</CardTitle></CardHeader>
          <CardContent>
            {upcomingTasks.length === 0 ? (
              <p className="text-xs text-muted-foreground">No upcoming dated tasks.</p>
            ) : (
              <ul className="divide-y divide-border text-xs">
                {upcomingTasks.map((t) => (
                  <li key={t.id} className="flex items-center justify-between py-2 gap-2">
                    <span className="font-medium truncate">{t.title}</span>
                    <span className="text-muted-foreground tabular-nums shrink-0">{t.due_date}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Recent activity</CardTitle></CardHeader>
          <CardContent>
            {recentFeed.length === 0 ? (
              <p className="text-xs text-muted-foreground">No activity recorded yet.</p>
            ) : (
              <ul className="divide-y divide-border text-xs">
                {recentFeed.map((item, i) => (
                  <li key={i} className="flex items-center justify-between py-2 gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Badge variant="outline">{item.category}</Badge>
                      <span className="truncate">{item.title}</span>
                    </div>
                    <span className="text-muted-foreground tabular-nums shrink-0">{item.date}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
