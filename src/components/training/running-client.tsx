"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Pencil, Download, Trophy, ExternalLink } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import {
  calculateAnnualRunningSummary,
  evaluateRaceGoal,
  formatDistance,
  formatPace,
  formatPaceSeconds,
  metersToDisplayDistance,
  PB_DISTANCE_OPTIONS,
  RACE_TARGETS,
  type DistanceUnit,
} from "@/lib/domain/running";
import { formatDuration, parseDurationToSeconds, getWeekBounds } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea, NativeSelect, FieldLabel } from "@/components/ui/input";
import { Badge, ProgressBar } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { SyncBadge, EmptyState, type SyncState } from "@/components/ui/sync-badge";
import type { RunLogRow } from "@/lib/types";

export function RunningClient({
  todayStr,
  goalYear,
  distanceUnit,
  annualTargetKm,
  initialRuns,
  initialProofs,
}: {
  todayStr: string;
  goalYear: number;
  distanceUnit: DistanceUnit;
  annualTargetKm: number;
  initialRuns: RunLogRow[];
  initialProofs: { id: string; distance_key: string; date: string; time_s: number; proof_notes: string | null }[];
}) {
  const router = useRouter();
  const [runs, setRuns] = React.useState<RunLogRow[]>(initialRuns);
  const [syncState, setSyncState] = React.useState<SyncState>("idle");
  const [syncMsg, setSyncMsg] = React.useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);

  // Form state
  const [date, setDate] = React.useState(todayStr);
  const [runType, setRunType] = React.useState<RunLogRow["run_type"]>("threshold");
  const [isOptional, setIsOptional] = React.useState(false);
  const [isPlanned, setIsPlanned] = React.useState(false);
  const [distanceKm, setDistanceKm] = React.useState("");
  const [durationStr, setDurationStr] = React.useState("");
  const [movingDurationStr, setMovingDurationStr] = React.useState("");
  const [paceMode, setPaceMode] = React.useState<"derived" | "manual_pace">("derived");
  const [manualPaceStr, setManualPaceStr] = React.useState("");
  const [avgHr, setAvgHr] = React.useState("");
  const [maxHr, setMaxHr] = React.useState("");
  const [elevation, setElevation] = React.useState("");
  const [cadence, setCadence] = React.useState("");
  const [rpe, setRpe] = React.useState("");
  const [surface, setSurface] = React.useState("");
  const [shoes, setShoes] = React.useState("");
  const [route, setRoute] = React.useState("");
  const [weather, setWeather] = React.useState("");
  const [isRace, setIsRace] = React.useState(false);
  const [isPb, setIsPb] = React.useState(false);
  const [pbKey, setPbKey] = React.useState("");
  const [pbCustomLabel, setPbCustomLabel] = React.useState("");
  const [externalUrl, setExternalUrl] = React.useState("");
  const [intervalNote, setIntervalNote] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [showAdvanced, setShowAdvanced] = React.useState(false);

  const annual = React.useMemo(
    () => calculateAnnualRunningSummary(runs, goalYear, todayStr, annualTargetKm),
    [runs, goalYear, todayStr, annualTargetKm]
  );

  const raceEvaluations = React.useMemo(
    () => RACE_TARGETS.map((t) => evaluateRaceGoal(t.key, runs, initialProofs)),
    [runs, initialProofs]
  );

  // Monthly mileage bar chart (Jan–Dec of goalYear)
  const monthlyData = React.useMemo(() => {
    const months = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];
    const totals = new Array<number>(12).fill(0);
    for (const r of runs) {
      if (r.is_planned || r.distance_m <= 0 || !r.date.startsWith(`${goalYear}-`)) continue;
      const m = Number(r.date.slice(5, 7)) - 1;
      if (m >= 0 && m < 12) totals[m]! += r.distance_m / 1000;
    }
    return months.map((label, i) => ({
      month: label,
      km: Math.round(totals[i]! * 100) / 100,
    }));
  }, [runs, goalYear]);

  // Weekly mileage (last 8 weeks)
  const weeklyData = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const r of runs) {
      if (r.is_planned || r.distance_m <= 0 || !r.date.startsWith(`${goalYear}-`)) continue;
      const { weekStart } = getWeekBounds(r.date);
      map.set(weekStart, (map.get(weekStart) ?? 0) + r.distance_m / 1000);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-10)
      .map(([week, km]) => ({ week: week.slice(5), km: Math.round(km * 100) / 100 }));
  }, [runs, goalYear]);

  // Verified PBs list (only runs explicitly marked is_pb)
  const verifiedPbs = React.useMemo(
    () =>
      runs.filter((r) => !r.is_planned && r.is_pb && r.distance_m > 0),
    [runs]
  );

  function resetForm() {
    setEditingId(null);
    setDate(todayStr);
    setRunType("threshold");
    setIsOptional(false);
    setIsPlanned(false);
    setDistanceKm("");
    setDurationStr("");
    setMovingDurationStr("");
    setPaceMode("derived");
    setManualPaceStr("");
    setAvgHr("");
    setMaxHr("");
    setElevation("");
    setCadence("");
    setRpe("");
    setSurface("");
    setShoes("");
    setRoute("");
    setWeather("");
    setIsRace(false);
    setIsPb(false);
    setPbKey("");
    setPbCustomLabel("");
    setExternalUrl("");
    setIntervalNote("");
    setNotes("");
    setShowAdvanced(false);
  }

  function openEdit(r: RunLogRow) {
    setEditingId(r.id);
    setDate(r.date);
    setRunType(r.run_type);
    setIsOptional(r.is_optional);
    setIsPlanned(r.is_planned);
    setDistanceKm(String(r.distance_m / 1000));
    setDurationStr(formatDuration(r.elapsed_time_s));
    setMovingDurationStr(r.moving_time_s ? formatDuration(r.moving_time_s) : "");
    setPaceMode(r.pace_input_mode);
    setManualPaceStr(r.manual_pace_s_per_km ? formatDuration(r.manual_pace_s_per_km) : "");
    setAvgHr(r.avg_hr ? String(r.avg_hr) : "");
    setMaxHr(r.max_hr ? String(r.max_hr) : "");
    setElevation(r.elevation_gain_m != null ? String(r.elevation_gain_m) : "");
    setCadence(r.cadence_spm ? String(r.cadence_spm) : "");
    setRpe(r.rpe != null ? String(r.rpe) : "");
    setSurface(r.surface ?? "");
    setShoes(r.shoes ?? "");
    setRoute(r.route ?? "");
    setWeather(r.weather ?? "");
    setIsRace(r.is_race);
    setIsPb(r.is_pb);
    setPbKey(r.pb_distance_key ?? "");
    setPbCustomLabel(r.pb_custom_label ?? "");
    setExternalUrl(r.external_url ?? "");
    setIntervalNote(r.interval_structure?.[0]?.detail ?? "");
    setNotes(r.notes ?? "");
    setShowAdvanced(true);
    setDialogOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const dKm = Number(distanceKm);
    if (!Number.isFinite(dKm) || dKm <= 0) {
      setSyncState("error");
      setSyncMsg("Distance must be greater than 0 km");
      return;
    }
    const elapsedS = parseDurationToSeconds(durationStr);
    if (!elapsedS) {
      setSyncState("error");
      setSyncMsg("Enter duration as mm:ss or hh:mm:ss");
      return;
    }
    const movingS = movingDurationStr.trim() ? parseDurationToSeconds(movingDurationStr) : null;
    const manualPaceS =
      paceMode === "manual_pace" && manualPaceStr.trim()
        ? parseDurationToSeconds(manualPaceStr)
        : null;

    setSyncState("syncing");
    const payload = {
      ...(editingId ? { id: editingId } : {}),
      date,
      run_type: runType,
      is_optional: isOptional,
      is_planned: isPlanned,
      distance_m: Math.round(dKm * 1000),
      elapsed_time_s: elapsedS,
      moving_time_s: movingS,
      pace_input_mode: paceMode,
      manual_pace_s_per_km: manualPaceS,
      avg_hr: avgHr ? Number(avgHr) : null,
      max_hr: maxHr ? Number(maxHr) : null,
      elevation_gain_m: elevation !== "" ? Number(elevation) : null,
      cadence_spm: cadence ? Number(cadence) : null,
      rpe: rpe ? Number(rpe) : null,
      surface: surface.trim() || null,
      shoes: shoes.trim() || null,
      route: route.trim() || null,
      weather: weather.trim() || null,
      is_race: isRace,
      is_pb: isPb,
      pb_distance_key: isPb && pbKey ? pbKey : null,
      pb_custom_label: isPb && pbKey === "custom" ? pbCustomLabel.trim() || null : null,
      interval_structure: intervalNote.trim()
        ? [{ label: "Structure", detail: intervalNote.trim() }]
        : null,
      external_url: externalUrl.trim() || null,
      source: "manual",
      notes: notes.trim() || null,
    };

    const res = await fetch("/api/runs", {
      method: editingId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      setSyncState("error");
      setSyncMsg(json.error ?? "Failed to save run");
      return;
    }
    const saved = json.data as RunLogRow;
    setRuns((prev) =>
      editingId ? prev.map((r) => (r.id === editingId ? saved : r)) : [saved, ...prev]
    );
    setDialogOpen(false);
    resetForm();
    setSyncState("saved");
    setSyncMsg(editingId ? "Run updated" : "Run logged");
    router.refresh();
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Delete this run record?")) return;
    const res = await fetch(`/api/runs?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      setRuns((prev) => prev.filter((r) => r.id !== id));
      setSyncState("saved");
      setSyncMsg("Run deleted");
      router.refresh();
    }
  }

  return (
    <div className="space-y-5">
      {/* Header Actions */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">{goalYear} Annual Mileage & Race Targets</h2>
          <SyncBadge state={syncState} message={syncMsg} />
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" asChild>
            <a href="/api/export?format=csv&dataset=runs">
              <Download className="h-3.5 w-3.5" /> CSV
            </a>
          </Button>
          <Dialog
            open={dialogOpen}
            onOpenChange={(o) => {
              setDialogOpen(o);
              if (!o) resetForm();
            }}
          >
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="h-3.5 w-3.5" /> Log run
              </Button>
            </DialogTrigger>
            <DialogContent
              className="max-w-xl"
              title={editingId ? "Edit run" : "Log run"}
              description="Canonical distance stored in integer meters; duration in integer seconds."
            >
              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <FieldLabel>Date</FieldLabel>
                    <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
                  </div>
                  <div className="space-y-1">
                    <FieldLabel>Run type</FieldLabel>
                    <NativeSelect
                      value={runType}
                      onChange={(e) => setRunType(e.target.value as RunLogRow["run_type"])}
                    >
                      <option value="long">Long Run</option>
                      <option value="threshold">Threshold</option>
                      <option value="intervals">Intervals</option>
                      <option value="easy">Easy</option>
                      <option value="tempo">Tempo</option>
                      <option value="recovery">Recovery</option>
                      <option value="race">Race</option>
                      <option value="time_trial">Time Trial</option>
                      <option value="other">Other</option>
                    </NativeSelect>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <FieldLabel>Total distance (km)</FieldLabel>
                    <Input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      placeholder="5.42"
                      value={distanceKm}
                      onChange={(e) => setDistanceKm(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <FieldLabel>Elapsed time (mm:ss or hh:mm:ss)</FieldLabel>
                    <Input
                      required
                      placeholder="28:30"
                      value={durationStr}
                      onChange={(e) => setDurationStr(e.target.value)}
                    />
                  </div>
                </div>
                {Number(distanceKm) > 0 && parseDurationToSeconds(durationStr) && (
                  <p className="text-xs text-muted-foreground">
                    Derived average pace:{" "}
                    <strong className="text-foreground tabular-nums">
                      {formatPace(
                        Math.round(Number(distanceKm) * 1000),
                        parseDurationToSeconds(durationStr)!,
                        distanceUnit
                      )}
                    </strong>
                  </p>
                )}

                <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={isOptional} onChange={(e) => setIsOptional(e.target.checked)} />
                    Optional easy run
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={isPlanned} onChange={(e) => setIsPlanned(e.target.checked)} />
                    Planned (excluded from mileage)
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={isRace} onChange={(e) => setIsRace(e.target.checked)} />
                    Race effort
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={isPb} onChange={(e) => setIsPb(e.target.checked)} />
                    Mark as verified PB
                  </label>
                </div>

                {isPb && (
                  <div className="grid grid-cols-2 gap-3 rounded-lg border border-primary/30 bg-primary/5 p-2.5">
                    <div className="space-y-1">
                      <FieldLabel>PB distance category</FieldLabel>
                      <NativeSelect value={pbKey} onChange={(e) => setPbKey(e.target.value)} required>
                        <option value="">Select…</option>
                        {PB_DISTANCE_OPTIONS.map((o) => (
                          <option key={o.key} value={o.key}>
                            {o.label}
                          </option>
                        ))}
                      </NativeSelect>
                    </div>
                    {pbKey === "custom" && (
                      <div className="space-y-1">
                        <FieldLabel>Custom label</FieldLabel>
                        <Input
                          value={pbCustomLabel}
                          onChange={(e) => setPbCustomLabel(e.target.value)}
                          placeholder="e.g. 8K"
                        />
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="text-xs font-medium text-primary hover:underline cursor-pointer"
                >
                  {showAdvanced ? "Hide extra fields" : "Show HR, elevation, intervals, route, shoes, link…"}
                </button>

                {showAdvanced && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <FieldLabel>Moving time (opt)</FieldLabel>
                      <Input placeholder="27:50" value={movingDurationStr} onChange={(e) => setMovingDurationStr(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <FieldLabel>Pace source</FieldLabel>
                      <NativeSelect value={paceMode} onChange={(e) => setPaceMode(e.target.value as "derived" | "manual_pace")}>
                        <option value="derived">Auto from dist/time</option>
                        <option value="manual_pace">Manual pace</option>
                      </NativeSelect>
                    </div>
                    {paceMode === "manual_pace" && (
                      <div className="space-y-1">
                        <FieldLabel>Manual pace (/km)</FieldLabel>
                        <Input placeholder="5:15" value={manualPaceStr} onChange={(e) => setManualPaceStr(e.target.value)} />
                      </div>
                    )}
                    <div className="space-y-1">
                      <FieldLabel>Avg HR (bpm)</FieldLabel>
                      <Input type="number" value={avgHr} onChange={(e) => setAvgHr(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <FieldLabel>Max HR (bpm)</FieldLabel>
                      <Input type="number" value={maxHr} onChange={(e) => setMaxHr(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <FieldLabel>Elevation gain (m)</FieldLabel>
                      <Input type="number" value={elevation} onChange={(e) => setElevation(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <FieldLabel>Cadence (spm)</FieldLabel>
                      <Input type="number" value={cadence} onChange={(e) => setCadence(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <FieldLabel>RPE (1–10)</FieldLabel>
                      <Input type="number" step="0.5" min="1" max="10" value={rpe} onChange={(e) => setRpe(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <FieldLabel>Surface</FieldLabel>
                      <Input placeholder="Road / Track" value={surface} onChange={(e) => setSurface(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <FieldLabel>Shoes</FieldLabel>
                      <Input value={shoes} onChange={(e) => setShoes(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <FieldLabel>Route / Location</FieldLabel>
                      <Input value={route} onChange={(e) => setRoute(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <FieldLabel>Weather</FieldLabel>
                      <Input value={weather} onChange={(e) => setWeather(e.target.value)} />
                    </div>
                    <div className="col-span-2 sm:col-span-3 space-y-1">
                      <FieldLabel>Interval structure (opt)</FieldLabel>
                      <Input
                        placeholder="e.g. 2 km warm-up + 5×800 m @ 4:20 w/ 400 m jog + 1 km cool-down"
                        value={intervalNote}
                        onChange={(e) => setIntervalNote(e.target.value)}
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-3 space-y-1">
                      <FieldLabel>External activity link (e.g. Strava)</FieldLabel>
                      <Input type="url" placeholder="https://…" value={externalUrl} onChange={(e) => setExternalUrl(e.target.value)} />
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <FieldLabel>Notes</FieldLabel>
                  <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
                </div>

                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" onClick={() => setDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit">{editingId ? "Update run" : "Save run"}</Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Annual Mileage Progress Card */}
      <Card className="p-4 sm:p-5 space-y-3">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <div>
            <span className="text-3xl font-semibold tabular-nums">
              {annual.totalDistanceKm.toFixed(2)}
            </span>{" "}
            <span className="text-sm text-muted-foreground">/ {annualTargetKm} km ({annual.percentComplete.toFixed(1)}%)</span>
          </div>
          <div className="text-xs text-muted-foreground tabular-nums">
            {annual.remainingKm.toFixed(1)} km remaining ·{" "}
            {annual.requiredKmPerRemainingWeek !== null
              ? `~${annual.requiredKmPerRemainingWeek.toFixed(1)} km/wk needed over remaining ${annual.remainingWeeksInYear.toFixed(1)} wks`
              : "Goal year completed"}
          </div>
        </div>
        <ProgressBar value={annual.totalDistanceKm} max={annualTargetKm} />
        <div className="grid grid-cols-2 gap-3 pt-1 sm:grid-cols-5 text-xs">
          <div>
            <div className="text-muted-foreground">Actual runs</div>
            <div className="font-semibold tabular-nums">{annual.runCount}</div>
          </div>
          <div>
            <div className="text-muted-foreground">Avg distance</div>
            <div className="font-semibold tabular-nums">
              {annual.averageDistanceM ? formatDistance(annual.averageDistanceM, distanceUnit) : "—"}
            </div>
          </div>
          <div>
            <div className="text-muted-foreground">Longest run</div>
            <div className="font-semibold tabular-nums">
              {annual.longestRun ? formatDistance(annual.longestRun.distanceM, distanceUnit) : "—"}
            </div>
          </div>
          <div>
            <div className="text-muted-foreground">Quality runs</div>
            <div className="font-semibold tabular-nums">
              L:{annual.qualityCounts.long} · T:{annual.qualityCounts.threshold} · I:{annual.qualityCounts.intervals}
            </div>
          </div>
          <div>
            <div className="text-muted-foreground">Optional easy</div>
            <div className="font-semibold tabular-nums">{annual.optionalEasyRunCount}</div>
          </div>
        </div>
      </Card>

      {/* Strict Sub-Time Race Goal Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {raceEvaluations.map((ev) => (
          <Card key={ev.key} className="p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">{ev.label}</span>
              <Badge
                variant={
                  ev.status === "achieved"
                    ? "success"
                    : ev.status === "exact_target"
                    ? "warning"
                    : "outline"
                }
              >
                &lt; {ev.displayTarget}
              </Badge>
            </div>
            <div className="text-xl font-semibold tabular-nums">
              {ev.bestVerifiedTimeS !== null ? formatDuration(ev.bestVerifiedTimeS) : "—"}
            </div>
            <div className="text-[11px] text-muted-foreground">{ev.statusText}</div>
            {ev.bestVerifiedDate && (
              <div className="text-[10px] text-muted-foreground tabular-nums">
                Verified PB · {ev.bestVerifiedDate}
              </div>
            )}
          </Card>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Monthly mileage ({goalYear})</CardTitle>
            <CardDescription>Actual completed runs only (km)</CardDescription>
          </CardHeader>
          <CardContent className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: "var(--muted-fg)" }} />
                <YAxis tick={{ fontSize: 11, fill: "var(--muted-fg)" }} unit=" km" />
                <Tooltip
                  formatter={(v) => [`${Number(v).toFixed(2)} km`, "Distance"]}
                  contentStyle={{ backgroundColor: "var(--card)", borderColor: "var(--border)", borderRadius: "8px", fontSize: "12px" }}
                />
                <Bar dataKey="km" fill="var(--primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent weekly mileage</CardTitle>
            <CardDescription>Last 10 logged weeks (Mon–Sun, km)</CardDescription>
          </CardHeader>
          <CardContent className="h-56">
            {weeklyData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                Log runs to see weekly mileage.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="week" tick={{ fontSize: 11, fill: "var(--muted-fg)" }} />
                  <YAxis tick={{ fontSize: 11, fill: "var(--muted-fg)" }} unit=" km" />
                  <Tooltip
                    formatter={(v) => [`${Number(v).toFixed(2)} km`, "Weekly"]}
                    contentStyle={{ backgroundColor: "var(--card)", borderColor: "var(--border)", borderRadius: "8px", fontSize: "12px" }}
                  />
                  <Bar dataKey="km" fill="var(--success)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Verified PBs */}
      {verifiedPbs.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-warning" />
              Verified personal bests ({verifiedPbs.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {verifiedPbs.map((pb) => (
              <div key={pb.id} className="rounded-lg border border-border px-3 py-2 text-xs">
                <div className="font-semibold uppercase">
                  {pb.pb_distance_key === "custom" ? pb.pb_custom_label || "Custom" : pb.pb_distance_key}
                </div>
                <div className="tabular-nums font-medium">{formatDuration(pb.elapsed_time_s)}</div>
                <div className="text-[10px] text-muted-foreground tabular-nums">{pb.date}</div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Run History Table */}
      <Card>
        <CardHeader>
          <CardTitle>Run log ({runs.length})</CardTitle>
          <CardDescription>Planned entries are flagged and excluded from annual mileage.</CardDescription>
        </CardHeader>
        <CardContent>
          {runs.length === 0 ? (
            <EmptyState
              title="No runs logged yet"
              description="Record your Sunday long run, threshold, or interval session with exact distance and elapsed time."
              action={
                <Button size="sm" onClick={() => setDialogOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Log run
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="py-2 px-2 font-medium">Date</th>
                    <th className="py-2 px-2 font-medium">Type</th>
                    <th className="py-2 px-2 font-medium text-right">Distance</th>
                    <th className="py-2 px-2 font-medium text-right">Time</th>
                    <th className="py-2 px-2 font-medium text-right">Pace</th>
                    <th className="py-2 px-2 font-medium">Flags</th>
                    <th className="py-2 px-2 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {runs.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 px-2 tabular-nums whitespace-nowrap">{r.date}</td>
                      <td className="py-2.5 px-2 capitalize whitespace-nowrap">{r.run_type}</td>
                      <td className="py-2.5 px-2 text-right font-semibold tabular-nums whitespace-nowrap">
                        {metersToDisplayDistance(r.distance_m, distanceUnit).toFixed(2)} {distanceUnit}
                      </td>
                      <td className="py-2.5 px-2 text-right tabular-nums whitespace-nowrap">
                        {formatDuration(r.elapsed_time_s)}
                      </td>
                      <td className="py-2.5 px-2 text-right tabular-nums whitespace-nowrap">
                        {r.pace_input_mode === "manual_pace" && r.manual_pace_s_per_km
                          ? `${formatPaceSeconds(r.manual_pace_s_per_km, distanceUnit)} (manual)`
                          : formatPace(r.distance_m, r.elapsed_time_s, distanceUnit)}
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="flex items-center gap-1 flex-wrap">
                          {r.is_planned && <Badge variant="warning">Planned</Badge>}
                          {r.is_optional && <Badge variant="default">Optional</Badge>}
                          {r.is_race && <Badge variant="primary">Race</Badge>}
                          {r.is_pb && <Badge variant="success">PB</Badge>}
                          {r.source !== "manual" && <Badge variant="outline">{r.source}</Badge>}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-right whitespace-nowrap">
                        {r.external_url && (
                          <a
                            href={r.external_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex p-1.5 text-muted-foreground hover:text-primary"
                            aria-label="Open external activity"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEdit(r)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-danger"
                          onClick={() => handleDelete(r.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
