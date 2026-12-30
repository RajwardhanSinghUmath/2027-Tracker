"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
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
  Legend,
} from "recharts";
import { formatDuration } from "@/lib/dates";
import { RACE_TARGETS } from "@/lib/domain/running";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, ProgressBar } from "@/components/ui/badge";

const LIFT_DEFS = [
  { key: "bench", label: "Bench", targetKg: 80, color: "#3b82f6" },
  { key: "squat", label: "Squat", targetKg: 100, color: "#14b8a6" },
  { key: "deadlift", label: "Deadlift", targetKg: 130, color: "#f59e0b" },
] as const;

export function DashboardSimpleClient({
  goalYear,
  lifts,
  runs,
  weightTrend,
  latestWeight,
  dailyStudy,
  weeklyStats,
}: {
  goalYear: number;
  lifts: { date: string; lift_key: string; load_kg: number }[];
  runs: { date: string; distance_key: string; time_s: number }[];
  weightTrend: { date: string; weight: number; ma7: number | null; hasLongGapBefore: boolean }[];
  latestWeight: { date: string; weight_kg: number } | null;
  dailyStudy: { date: string; hours: number | null }[];
  weeklyStats: { week: string; liftsDone: number; runsDone: number; studyHours: number }[];
}) {
  // Break weight line across >7d gaps
  const weightSeries: { date: string; weight: number | null; ma7: number | null }[] = [];
  for (const p of weightTrend) {
    if (p.hasLongGapBefore) weightSeries.push({ date: "gap", weight: null, ma7: null });
    weightSeries.push({ date: p.date, weight: p.weight, ma7: p.ma7 });
  }

  // Merge lift PR dates into one multi-line progression series
  const liftDateSet = Array.from(new Set(lifts.map((l) => l.date))).sort();
  const liftChartData = liftDateSet.map((d) => {
    const row: Record<string, string | number | null> = { date: d.slice(5) };
    for (const def of LIFT_DEFS) {
      const vals = lifts.filter((l) => l.date === d && l.lift_key === def.key);
      row[def.key] = vals.length > 0 ? Math.max(...vals.map((v) => v.load_kg)) : null;
    }
    return row;
  });

  const currentWeek = weeklyStats[weeklyStats.length - 1];
  const week14StudyTotal = Math.round(dailyStudy.reduce((s, d) => s + (d.hours ?? 0), 0) * 100) / 100;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{goalYear} Dashboard</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Weekly checklist consistency, study hours, weight, and all 7 PR targets.
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" asChild>
            <Link href="/prs"><Plus className="h-3.5 w-3.5" /> Log PR / Weight</Link>
          </Button>
          <Button size="sm" asChild>
            <Link href="/today">Today</Link>
          </Button>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4 space-y-1.5">
          <div className="text-xs text-muted-foreground">This week&apos;s PPLPP</div>
          <div className="text-2xl font-semibold tabular-nums">
            {currentWeek?.liftsDone ?? 0} / 5
          </div>
          <ProgressBar value={currentWeek?.liftsDone ?? 0} max={5} barClassName={(currentWeek?.liftsDone ?? 0) === 5 ? "bg-success" : "bg-primary"} />
        </Card>
        <Card className="p-4 space-y-1.5">
          <div className="text-xs text-muted-foreground">This week&apos;s runs</div>
          <div className="text-2xl font-semibold tabular-nums">
            {currentWeek?.runsDone ?? 0} / 3
          </div>
          <ProgressBar value={currentWeek?.runsDone ?? 0} max={3} barClassName={(currentWeek?.runsDone ?? 0) === 3 ? "bg-success" : "bg-primary"} />
        </Card>
        <Card className="p-4 space-y-1.5">
          <div className="text-xs text-muted-foreground">Study (last 14d)</div>
          <div className="text-2xl font-semibold tabular-nums">{week14StudyTotal} h</div>
          <div className="text-[11px] text-muted-foreground tabular-nums">
            {currentWeek?.studyHours ?? 0} h this week
          </div>
        </Card>
        <Card className="p-4 space-y-1.5">
          <div className="text-xs text-muted-foreground">Body weight</div>
          <div className="text-2xl font-semibold tabular-nums">
            {latestWeight ? `${latestWeight.weight_kg} kg` : "—"}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {latestWeight ? `Target 70 kg · ${latestWeight.date}` : "No weigh-in yet"}
          </div>
        </Card>
      </div>

      {/* PR Target Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {LIFT_DEFS.map((def) => {
          const vals = lifts.filter((l) => l.lift_key === def.key);
          const best = vals.length > 0 ? Math.max(...vals.map((v) => v.load_kg)) : null;
          const hit = best !== null && best >= def.targetKg;
          return (
            <Card key={def.key} className="p-3 text-xs space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className="font-semibold">{def.label}</span>
                <Badge variant={hit ? "success" : "outline"}>{def.targetKg}</Badge>
              </div>
              <div className="text-lg font-semibold tabular-nums">
                {best !== null ? `${best} kg` : "—"}
              </div>
            </Card>
          );
        })}

        {RACE_TARGETS.map((def) => {
          const vals = runs.filter((r) => r.distance_key === def.key);
          const best = vals.length > 0 ? Math.min(...vals.map((v) => v.time_s)) : null;
          const hit = best !== null && best < def.targetTimeS;
          const exact = best !== null && best === def.targetTimeS;
          return (
            <Card key={def.key} className="p-3 text-xs space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className="font-semibold">{def.key === "hm" ? "HM" : def.key.toUpperCase()}</span>
                <Badge variant={hit ? "success" : exact ? "warning" : "outline"}>
                  &lt;{def.displayTarget}
                </Badge>
              </div>
              <div className="text-lg font-semibold tabular-nums">
                {best !== null ? formatDuration(best) : "—"}
              </div>
            </Card>
          );
        })}
      </div>

      {/* Graphs Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Study Hours (last 14 days) */}
        <Card>
          <CardHeader>
            <CardTitle>Study hours (last 14 days)</CardTitle>
            <CardDescription>Daily hours logged · Unlogged days stay blank</CardDescription>
          </CardHeader>
          <CardContent className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyStudy}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: "var(--muted-fg)" }} />
                <YAxis tick={{ fontSize: 10, fill: "var(--muted-fg)" }} unit="h" />
                <Tooltip
                  formatter={(v) => [v != null ? `${v} hrs` : "Not logged", "Study"]}
                  contentStyle={{ backgroundColor: "var(--card)", borderColor: "var(--border)", borderRadius: "8px", fontSize: "12px" }}
                />
                <Bar dataKey="hours" fill="var(--primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Body Weight Trend */}
        <Card>
          <CardHeader>
            <CardTitle>Body weight trend</CardTitle>
            <CardDescription>Actual weigh-ins + 7-day average vs 70 kg target</CardDescription>
          </CardHeader>
          <CardContent className="h-60">
            {weightSeries.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                Log weigh-ins anytime on Today or PRs & Weight.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weightSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: "var(--muted-fg)" }} />
                  <YAxis domain={["auto", "auto"]} tick={{ fontSize: 10, fill: "var(--muted-fg)" }} unit=" kg" />
                  <Tooltip contentStyle={{ backgroundColor: "var(--card)", borderColor: "var(--border)", borderRadius: "8px", fontSize: "12px" }} />
                  <ReferenceLine y={70} stroke="var(--success)" strokeDasharray="4 4" label={{ value: "70 kg", fill: "var(--success)", fontSize: 10, position: "insideTopRight" }} />
                  <Line type="monotone" dataKey="weight" name="Weigh-in" stroke="var(--muted-fg)" dot={{ r: 3 }} connectNulls={false} />
                  <Line type="monotone" dataKey="ma7" name="7d avg" stroke="var(--primary)" strokeWidth={2} dot={false} connectNulls={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Weekly Workouts & Runs Consistency */}
        <Card>
          <CardHeader>
            <CardTitle>Weekly PPLPP & Runs (last 8 weeks)</CardTitle>
            <CardDescription>Completed lifts (out of 5) & priority runs (out of 3)</CardDescription>
          </CardHeader>
          <CardContent className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyStats}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="week" tick={{ fontSize: 10, fill: "var(--muted-fg)" }} />
                <YAxis domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} tick={{ fontSize: 10, fill: "var(--muted-fg)" }} />
                <Tooltip contentStyle={{ backgroundColor: "var(--card)", borderColor: "var(--border)", borderRadius: "8px", fontSize: "12px" }} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar dataKey="liftsDone" name="Lifts (/5)" fill="var(--primary)" radius={[3, 3, 0, 0]} />
                <Bar dataKey="runsDone" name="Runs (/3)" fill="var(--success)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Strength PR Progression */}
        <Card>
          <CardHeader>
            <CardTitle>Strength PR progression (kg)</CardTitle>
            <CardDescription>Bench (80) · Squat (100) · Deadlift (130)</CardDescription>
          </CardHeader>
          <CardContent className="h-60">
            {liftChartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                Log Bench, Squat, or Deadlift PRs to see progression.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={liftChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: "var(--muted-fg)" }} />
                  <YAxis domain={["auto", "auto"]} tick={{ fontSize: 10, fill: "var(--muted-fg)" }} unit=" kg" />
                  <Tooltip contentStyle={{ backgroundColor: "var(--card)", borderColor: "var(--border)", borderRadius: "8px", fontSize: "12px" }} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  {LIFT_DEFS.map((def) => (
                    <Line
                      key={def.key}
                      type="monotone"
                      dataKey={def.key}
                      name={def.label}
                      stroke={def.color}
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      connectNulls
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Weekly Study Hours Trend */}
      <Card>
        <CardHeader>
          <CardTitle>Weekly study hours (last 8 weeks)</CardTitle>
          <CardDescription>Total hours logged per Monday–Sunday week</CardDescription>
        </CardHeader>
        <CardContent className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklyStats}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="week" tick={{ fontSize: 10, fill: "var(--muted-fg)" }} />
              <YAxis tick={{ fontSize: 10, fill: "var(--muted-fg)" }} unit="h" />
              <Tooltip formatter={(v) => [`${v} hrs`, "Weekly study"]} contentStyle={{ backgroundColor: "var(--card)", borderColor: "var(--border)", borderRadius: "8px", fontSize: "12px" }} />
              <Bar dataKey="studyHours" fill="var(--success)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}
