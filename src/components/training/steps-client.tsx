"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  AlertCircle,
  Trash2,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
} from "recharts";
import { addDays, formatDisplayDate } from "@/lib/dates";
import { calculatePeriodStepSummary } from "@/lib/domain/steps";
import { formatNumber, formatSignedNumber } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, FieldLabel } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { SyncBadge, type SyncState } from "@/components/ui/sync-badge";
import type { StepLogRow } from "@/lib/types";

export function StepsClient({
  todayStr,
  dailyTarget,
  weekStart,
  weekEnd,
  monthStr,
  monthStart,
  monthEnd,
  initialLogs,
}: {
  todayStr: string;
  dailyTarget: number;
  weekStart: string;
  weekEnd: string;
  monthStr: string;
  monthStart: string;
  monthEnd: string;
  initialLogs: StepLogRow[];
}) {
  const router = useRouter();
  const [logs, setLogs] = React.useState<StepLogRow[]>(initialLogs);
  const [syncState, setSyncState] = React.useState<SyncState>("idle");
  const [syncMsg, setSyncMsg] = React.useState<string | null>(null);

  const [entryDate, setEntryDate] = React.useState(todayStr);
  const [entrySteps, setEntrySteps] = React.useState("");
  const [entryNotes, setEntryNotes] = React.useState("");

  // Batch entry state
  const [batchOpen, setBatchOpen] = React.useState(false);
  const [batchValues, setBatchValues] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    setLogs(initialLogs);
  }, [initialLogs]);

  const weekSummary = React.useMemo(
    () => calculatePeriodStepSummary(logs, weekStart, weekEnd, dailyTarget),
    [logs, weekStart, weekEnd, dailyTarget]
  );

  const monthSummary = React.useMemo(
    () => calculatePeriodStepSummary(logs, monthStart, monthEnd, dailyTarget),
    [logs, monthStart, monthEnd, dailyTarget]
  );

  const chartData = weekSummary.days.map((d) => ({
    label: formatDisplayDate(d.date, { weekday: "short", day: "numeric" }),
    date: d.date,
    steps: d.steps, // null stays missing (no fabricated 0 bar)
    status: d.status,
  }));

  async function saveSingleStep(date: string, steps: number, notes?: string) {
    setSyncState("syncing");
    setSyncMsg(null);
    const existing = logs.find((l) => l.date === date && l.source === "manual");
    const res = await fetch("/api/steps", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date,
        steps,
        source: "manual",
        notes: notes ?? existing?.notes ?? null,
        version: existing?.version,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setSyncState("error");
      setSyncMsg(json.error ?? "Failed to save");
      return false;
    }
    setLogs((prev) => [
      json.data as StepLogRow,
      ...prev.filter((l) => !(l.date === date && l.source === "manual")),
    ]);
    setSyncState("saved");
    setSyncMsg(`Saved ${formatNumber(steps)} for ${date}`);
    router.refresh();
    return true;
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = Number(entrySteps.replace(/,/g, "").trim());
    if (!Number.isInteger(cleaned) || cleaned < 0 || cleaned > 250000) {
      setSyncState("error");
      setSyncMsg("Enter a valid whole integer (0–250,000)");
      return;
    }
    const ok = await saveSingleStep(entryDate, cleaned, entryNotes.trim() || undefined);
    if (ok) {
      setEntrySteps("");
      setEntryNotes("");
    }
  }

  async function handleBatchSave(e: React.FormEvent) {
    e.preventDefault();
    const entries = Object.entries(batchValues).filter(([, v]) => v.trim() !== "");
    if (entries.length === 0) return;
    setSyncState("syncing");
    let savedCount = 0;
    for (const [date, raw] of entries) {
      const n = Number(raw.replace(/,/g, "").trim());
      if (!Number.isInteger(n) || n < 0 || n > 250000) continue;
      const ok = await saveSingleStep(date, n);
      if (ok) savedCount++;
    }
    setBatchValues({});
    setBatchOpen(false);
    setSyncMsg(`Saved ${savedCount} day(s)`);
  }

  async function handleDelete(date: string) {
    const existing = logs.find((l) => l.date === date && l.source === "manual");
    if (!existing) return;
    if (!window.confirm(`Delete step record for ${date} (${formatNumber(existing.steps)} steps)?`)) {
      return;
    }
    const res = await fetch(`/api/steps?id=${existing.id}`, { method: "DELETE" });
    if (res.ok) {
      setLogs((prev) => prev.filter((l) => l.id !== existing.id));
      setSyncState("saved");
      setSyncMsg(`Deleted ${date}`);
      router.refresh();
    }
  }

  return (
    <div className="space-y-5">
      {/* Top Entry Bar + Actions */}
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2">
              Log or edit exact daily steps
              <SyncBadge state={syncState} message={syncMsg} />
            </CardTitle>
            <CardDescription>
              One manual record per date. Saving an existing date updates it without creating duplicates.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Dialog open={batchOpen} onOpenChange={setBatchOpen}>
              <DialogTrigger asChild>
                <Button size="sm" variant="outline">
                  <Plus className="h-3.5 w-3.5" /> Batch week
                </Button>
              </DialogTrigger>
              <DialogContent
                title="Batch enter week steps"
                description={`Week ${weekStart} to ${weekEnd}. Leave blank to keep existing or missing.`}
              >
                <form onSubmit={handleBatchSave} className="space-y-2.5">
                  {weekSummary.days.map((d) => (
                    <div key={d.date} className="flex items-center justify-between gap-3">
                      <span className="text-xs font-medium w-32 tabular-nums">
                        {formatDisplayDate(d.date, { weekday: "short", day: "numeric", month: "short" })}
                      </span>
                      <Input
                        type="number"
                        inputMode="numeric"
                        min="0"
                        max="250000"
                        step="1"
                        placeholder={d.steps !== null ? `Current: ${d.steps}` : "Missing"}
                        value={batchValues[d.date] ?? ""}
                        onChange={(e) =>
                          setBatchValues((prev) => ({ ...prev, [d.date]: e.target.value }))
                        }
                        className="tabular-nums"
                      />
                    </div>
                  ))}
                  <div className="flex justify-end gap-2 pt-2">
                    <Button type="button" variant="ghost" onClick={() => setBatchOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit">Save entries</Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
            <Button size="sm" variant="outline" asChild>
              <a href="/api/export?format=csv&dataset=steps">
                <Download className="h-3.5 w-3.5" /> CSV
              </a>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleFormSubmit} className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <div className="sm:col-span-3 space-y-1">
              <FieldLabel>Date</FieldLabel>
              <Input
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                required
              />
            </div>
            <div className="sm:col-span-3 space-y-1">
              <FieldLabel>Exact steps</FieldLabel>
              <Input
                type="number"
                inputMode="numeric"
                min="0"
                max="250000"
                step="1"
                placeholder="15420"
                value={entrySteps}
                onChange={(e) => setEntrySteps(e.target.value)}
                required
                className="tabular-nums"
              />
            </div>
            <div className="sm:col-span-4 space-y-1">
              <FieldLabel>Notes (optional)</FieldLabel>
              <Input
                placeholder="Source or context"
                value={entryNotes}
                onChange={(e) => setEntryNotes(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2 flex items-end">
              <Button type="submit" className="w-full">
                Save
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Week Selector & Summary */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold">
            Week: <span className="tabular-nums">{weekStart}</span> to{" "}
            <span className="tabular-nums">{weekEnd}</span> (Mon–Sun)
          </h2>
          <p className="text-xs text-muted-foreground">
            Weekly target = {formatNumber(dailyTarget)} × {weekSummary.calendarDays} ={" "}
            <span className="tabular-nums">{formatNumber(weekSummary.periodTarget)}</span>
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="icon" asChild aria-label="Previous week">
            <Link href={`/training/steps?week=${addDays(weekStart, -7)}&month=${monthStr}`}>
              <ChevronLeft className="h-4 w-4" />
            </Link>
          </Button>
          <Button variant="secondary" size="sm" asChild>
            <Link href={`/training/steps?week=${todayStr}&month=${todayStr.slice(0, 7)}`}>
              This week
            </Link>
          </Button>
          <Button variant="outline" size="icon" asChild aria-label="Next week">
            <Link href={`/training/steps?week=${addDays(weekStart, 7)}&month=${monthStr}`}>
              <ChevronRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>

      {weekSummary.missingDays > 0 && (
        <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 px-4 py-2.5 text-xs">
          <AlertCircle className="h-4 w-4 text-warning mt-0.5 shrink-0" />
          <span>
            <strong>Partial week ({weekSummary.recordedDays}/7 days logged).</strong>{" "}
            {weekSummary.missingDays} day{weekSummary.missingDays === 1 ? " is" : "s are"} missing
            (unknown, not zero). Recorded total {formatNumber(weekSummary.recordedTotal)} is compared
            against the full 7-day target of {formatNumber(weekSummary.periodTarget)} (deficit{" "}
            {formatSignedNumber(weekSummary.surplusOrDeficit)} includes unlogged days). On recorded
            days only, surplus/deficit is{" "}
            <strong className="tabular-nums">
              {formatSignedNumber(weekSummary.surplusOrDeficitOnRecordedDays)}
            </strong>
            .
          </span>
        </div>
      )}

      {/* Weekly Metrics Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Card className="p-3.5">
          <div className="text-[11px] text-muted-foreground">Recorded total</div>
          <div className="mt-1 text-lg font-semibold tabular-nums">
            {formatNumber(weekSummary.recordedTotal)}
          </div>
          <div className="text-[10px] text-muted-foreground">
            {weekSummary.missingDays === 0 ? "Complete week" : `${weekSummary.missingDays} missing`}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-muted-foreground">Target</div>
          <div className="mt-1 text-lg font-semibold tabular-nums">
            {formatNumber(weekSummary.periodTarget)}
          </div>
          <div className="text-[10px] text-muted-foreground">
            Diff: {formatSignedNumber(weekSummary.surplusOrDeficit)}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-muted-foreground">Avg / recorded day</div>
          <div className="mt-1 text-lg font-semibold tabular-nums">
            {weekSummary.averagePerRecordedDay !== null
              ? formatNumber(weekSummary.averagePerRecordedDay)
              : "—"}
          </div>
          <div className="text-[10px] text-muted-foreground">
            {weekSummary.recordedDays} logged day(s)
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-muted-foreground">Avg / calendar day</div>
          <div className="mt-1 text-lg font-semibold tabular-nums">
            {weekSummary.averagePerCalendarDay !== null
              ? formatNumber(weekSummary.averagePerCalendarDay)
              : "—"}
          </div>
          <div className="text-[10px] text-muted-foreground">Divided by 7 days</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-muted-foreground">Best day</div>
          <div className="mt-1 text-lg font-semibold tabular-nums">
            {weekSummary.bestDay ? formatNumber(weekSummary.bestDay.steps) : "—"}
          </div>
          <div className="text-[10px] text-muted-foreground">
            {weekSummary.bestDay?.date ?? "No data"}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-muted-foreground">Lowest logged</div>
          <div className="mt-1 text-lg font-semibold tabular-nums">
            {weekSummary.lowestRecordedDay ? formatNumber(weekSummary.lowestRecordedDay.steps) : "—"}
          </div>
          <div className="text-[10px] text-muted-foreground">
            {weekSummary.lowestRecordedDay?.date ?? "No data"}
          </div>
        </Card>
      </div>

      {/* Daily Steps Chart */}
      <Card>
        <CardHeader>
          <CardTitle>Daily steps chart</CardTitle>
          <CardDescription>
            Target line at {formatNumber(dailyTarget)} steps · Missing days appear blank
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--muted-fg)" }} />
                <YAxis
                  tick={{ fontSize: 11, fill: "var(--muted-fg)" }}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  formatter={(value) => [
                    value !== null && value !== undefined
                      ? `${formatNumber(Number(value))} steps`
                      : "Missing",
                    "Steps",
                  ]}
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    borderColor: "var(--border)",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <ReferenceLine
                  y={dailyTarget}
                  stroke="var(--success)"
                  strokeDasharray="4 4"
                  label={{
                    value: `${dailyTarget / 1000}k target`,
                    position: "insideTopRight",
                    fill: "var(--success)",
                    fontSize: 10,
                  }}
                />
                <Bar dataKey="steps" radius={[4, 4, 0, 0]}>
                  {chartData.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={
                        entry.status === "above" || entry.status === "at_target"
                          ? "var(--success)"
                          : "var(--primary)"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Day-by-day Exact Table */}
      <Card>
        <CardHeader>
          <CardTitle>Exact daily records ({weekStart} – {weekEnd})</CardTitle>
          <CardDescription>
            Above target: {weekSummary.daysAboveTarget} · At target: {weekSummary.daysAtTarget} · Below: {weekSummary.daysBelowTarget} · Missing: {weekSummary.missingDays}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 sm:p-5 sm:pt-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-2 px-3 font-medium">Date</th>
                  <th className="py-2 px-3 font-medium text-right">Exact steps</th>
                  <th className="py-2 px-3 font-medium text-right">Diff vs {formatNumber(dailyTarget)}</th>
                  <th className="py-2 px-3 font-medium">Status</th>
                  <th className="py-2 px-3 font-medium">Notes</th>
                  <th className="py-2 px-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {weekSummary.days.map((d) => (
                  <tr key={d.date} className={d.status === "missing" ? "bg-muted/25" : ""}>
                    <td className="py-2.5 px-3 font-medium tabular-nums whitespace-nowrap">
                      {formatDisplayDate(d.date, { weekday: "short", day: "numeric", month: "short" })}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold tabular-nums">
                      {d.steps !== null ? formatNumber(d.steps) : "—"}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {d.differenceFromTarget !== null
                        ? formatSignedNumber(d.differenceFromTarget)
                        : "—"}
                    </td>
                    <td className="py-2.5 px-3">
                      {d.status === "above" && <Badge variant="success">Above</Badge>}
                      {d.status === "at_target" && <Badge variant="success">At target</Badge>}
                      {d.status === "below" && <Badge variant="warning">Below</Badge>}
                      {d.status === "missing" && <Badge variant="outline">Missing</Badge>}
                    </td>
                    <td className="py-2.5 px-3 text-muted-foreground max-w-[180px] truncate">
                      {d.notes ?? "—"}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-[11px]"
                        onClick={() => {
                          setEntryDate(d.date);
                          setEntrySteps(d.steps !== null ? String(d.steps) : "");
                          setEntryNotes(d.notes ?? "");
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                      >
                        {d.steps !== null ? "Edit" : "Add"}
                      </Button>
                      {d.steps !== null && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-danger"
                          onClick={() => handleDelete(d.date)}
                          aria-label={`Delete steps for ${d.date}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Monthly Summary Card */}
      <Card>
        <CardHeader>
          <CardTitle>Monthly overview ({monthStr})</CardTitle>
          <CardDescription>
            {monthSummary.recordedDays} of {monthSummary.calendarDays} days logged ·{" "}
            {monthSummary.missingDays > 0 ? "Partial month data" : "Complete month"}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-4 text-xs">
          <div>
            <div className="text-muted-foreground">Total recorded</div>
            <div className="mt-1 text-lg font-semibold tabular-nums">
              {formatNumber(monthSummary.recordedTotal)}
            </div>
          </div>
          <div>
            <div className="text-muted-foreground">Avg / recorded day</div>
            <div className="mt-1 text-lg font-semibold tabular-nums">
              {monthSummary.averagePerRecordedDay !== null
                ? formatNumber(monthSummary.averagePerRecordedDay)
                : "—"}
            </div>
          </div>
          <div>
            <div className="text-muted-foreground">Days ≥ {formatNumber(dailyTarget)}</div>
            <div className="mt-1 text-lg font-semibold tabular-nums">
              {monthSummary.daysAboveTarget + monthSummary.daysAtTarget}
            </div>
          </div>
          <div>
            <div className="text-muted-foreground">Longest 15k+ streak (secondary)</div>
            <div className="mt-1 text-lg font-semibold tabular-nums">
              {monthSummary.longestStreakMeetingTarget}d
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
