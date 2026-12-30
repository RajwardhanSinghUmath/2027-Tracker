"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Dumbbell, Activity, Scale, Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDuration, parseDurationToSeconds } from "@/lib/dates";
import { RACE_TARGETS } from "@/lib/domain/running";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, NativeSelect, FieldLabel } from "@/components/ui/input";
import { Badge, ProgressBar } from "@/components/ui/badge";
import { SyncBadge, type SyncState } from "@/components/ui/sync-badge";

interface LiftPr {
  id: string;
  date: string;
  lift_key: string;
  load_kg: number;
  notes: string | null;
}

interface RunPr {
  id: string;
  date: string;
  distance_key: string;
  time_s: number;
  proof_notes: string | null;
}

interface WeightEntry {
  id: string;
  date: string;
  weight_kg: number;
  notes: string | null;
}

const LIFT_DEFS = [
  { key: "bench", label: "Bench Press", targetKg: 80 },
  { key: "squat", label: "Squat", targetKg: 100 },
  { key: "deadlift", label: "Deadlift", targetKg: 130 },
] as const;

export function PrsClient({
  userId,
  todayStr,
  goalYear,
  initialLifts,
  initialRuns,
  initialWeights,
}: {
  userId: string;
  todayStr: string;
  goalYear: number;
  initialLifts: LiftPr[];
  initialRuns: RunPr[];
  initialWeights: WeightEntry[];
}) {
  const router = useRouter();
  const [lifts, setLifts] = React.useState<LiftPr[]>(initialLifts);
  const [runs, setRuns] = React.useState<RunPr[]>(initialRuns);
  const [weights, setWeights] = React.useState<WeightEntry[]>(initialWeights);
  const [syncState, setSyncState] = React.useState<SyncState>("idle");
  const [syncMsg, setSyncMsg] = React.useState<string | null>(null);

  // Lift PR form
  const [liftKey, setLiftKey] = React.useState("bench");
  const [liftDate, setLiftDate] = React.useState(todayStr);
  const [liftKg, setLiftKg] = React.useState("");
  const [liftNotes, setLiftNotes] = React.useState("");

  // Run PR form
  const [runDist, setRunDist] = React.useState("5k");
  const [runDate, setRunDate] = React.useState(todayStr);
  const [runTimeStr, setRunTimeStr] = React.useState("");
  const [runNotes, setRunNotes] = React.useState("");

  // Weight form
  const [weightDate, setWeightDate] = React.useState(todayStr);
  const [weightKg, setWeightKg] = React.useState("");
  const [weightNotes, setWeightNotes] = React.useState("");

  async function addLiftPr(e: React.FormEvent) {
    e.preventDefault();
    const kg = Number(liftKg);
    if (!Number.isFinite(kg) || kg <= 0) return;
    setSyncState("syncing");
    const def = LIFT_DEFS.find((d) => d.key === liftKey)!;
    const supabase = createClient();
    const { data, error } = await supabase
      .from("tested_prs")
      .insert({
        user_id: userId,
        date: liftDate,
        lift_key: liftKey,
        exercise_name: def.label,
        load_kg: kg,
        reps: 1,
        is_tested_1rm: true,
        notes: liftNotes.trim() || null,
      })
      .select("id, date, lift_key, load_kg, notes")
      .single();
    if (error) {
      setSyncState("error");
      setSyncMsg(error.message);
      return;
    }
    setLifts((prev) => [{ ...data, load_kg: Number(data.load_kg) }, ...prev]);
    setLiftKg("");
    setLiftNotes("");
    setSyncState("saved");
    setSyncMsg("Lift PR saved");
    router.refresh();
  }

  async function addRunPr(e: React.FormEvent) {
    e.preventDefault();
    const timeS = parseDurationToSeconds(runTimeStr);
    if (!timeS) {
      setSyncState("error");
      setSyncMsg("Enter time as mm:ss or hh:mm:ss (e.g. 24:45 or 1:58:30)");
      return;
    }
    setSyncState("syncing");
    const supabase = createClient();
    const { data, error } = await supabase
      .from("race_goal_proofs")
      .insert({
        user_id: userId,
        goal_year: goalYear,
        distance_key: runDist,
        date: runDate,
        time_s: timeS,
        proof_notes: runNotes.trim() || null,
      })
      .select("id, date, distance_key, time_s, proof_notes")
      .single();
    if (error) {
      setSyncState("error");
      setSyncMsg(error.message);
      return;
    }
    setRuns((prev) => [data as RunPr, ...prev]);
    setRunTimeStr("");
    setRunNotes("");
    setSyncState("saved");
    setSyncMsg("Run PR saved");
    router.refresh();
  }

  async function addWeight(e: React.FormEvent) {
    e.preventDefault();
    const w = Number(weightKg);
    if (!Number.isFinite(w) || w < 15 || w > 400) {
      setSyncState("error");
      setSyncMsg("Enter valid weight (kg)");
      return;
    }
    setSyncState("syncing");
    const supabase = createClient();
    const { data, error } = await supabase
      .from("body_measurements")
      .upsert(
        {
          user_id: userId,
          date: weightDate,
          weight_kg: w,
          notes: weightNotes.trim() || null,
          measured_at: new Date().toISOString(),
        },
        { onConflict: "user_id,date" }
      )
      .select("id, date, weight_kg, notes")
      .single();
    if (error) {
      setSyncState("error");
      setSyncMsg(error.message);
      return;
    }
    const row = { ...data, weight_kg: Number(data.weight_kg) };
    setWeights((prev) =>
      [row, ...prev.filter((x) => x.date !== weightDate)].sort((a, b) =>
        b.date.localeCompare(a.date)
      )
    );
    setWeightKg("");
    setWeightNotes("");
    setSyncState("saved");
    setSyncMsg("Weight saved");
    router.refresh();
  }

  async function removeRow(table: string, id: string, onDone: () => void) {
    if (!window.confirm("Delete this entry?")) return;
    const supabase = createClient();
    const { error } = await supabase.from(table).delete().eq("id", id).eq("user_id", userId);
    if (!error) {
      onDone();
      router.refresh();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">PRs & Weight</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Log Bench, Squat, Deadlift, 5K, 10K, Half Marathon, Marathon PRs, and body weight any day — never required daily.
          </p>
        </div>
        <SyncBadge state={syncState} message={syncMsg} />
      </div>

      {/* 1. STRENGTH PRs */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Dumbbell className="h-4 w-4 text-primary" />
            Strength PRs
          </CardTitle>
          <CardDescription>Targets: Bench 80 kg · Squat 100 kg · Deadlift 130 kg</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {LIFT_DEFS.map((def) => {
              const matching = lifts.filter((l) => l.lift_key === def.key);
              const best = matching.reduce<LiftPr | null>(
                (acc, cur) => (!acc || cur.load_kg > acc.load_kg ? cur : acc),
                null
              );
              const achieved = best !== null && best.load_kg >= def.targetKg;
              return (
                <div key={def.key} className="rounded-lg border border-border p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">{def.label}</span>
                    <Badge variant={achieved ? "success" : "outline"}>Target {def.targetKg} kg</Badge>
                  </div>
                  <div className="text-2xl font-semibold tabular-nums">
                    {best ? `${best.load_kg} kg` : "—"}
                  </div>
                  <ProgressBar
                    value={best?.load_kg ?? 0}
                    max={def.targetKg}
                    barClassName={achieved ? "bg-success" : "bg-primary"}
                  />
                  <div className="text-[11px] text-muted-foreground">
                    {best
                      ? achieved
                        ? `Target hit (${best.date})`
                        : `${(def.targetKg - best.load_kg).toFixed(1)} kg to go · ${best.date}`
                      : "No PR logged yet"}
                  </div>
                </div>
              );
            })}
          </div>

          <form onSubmit={addLiftPr} className="grid grid-cols-1 gap-2 sm:grid-cols-12 pt-1">
            <div className="sm:col-span-3 space-y-1">
              <FieldLabel>Lift</FieldLabel>
              <NativeSelect value={liftKey} onChange={(e) => setLiftKey(e.target.value)}>
                <option value="bench">Bench Press</option>
                <option value="squat">Squat</option>
                <option value="deadlift">Deadlift</option>
              </NativeSelect>
            </div>
            <div className="sm:col-span-2 space-y-1">
              <FieldLabel>Weight (kg)</FieldLabel>
              <Input type="number" step="0.5" min="1" placeholder="75" value={liftKg} onChange={(e) => setLiftKg(e.target.value)} required />
            </div>
            <div className="sm:col-span-2 space-y-1">
              <FieldLabel>Date</FieldLabel>
              <Input type="date" value={liftDate} onChange={(e) => setLiftDate(e.target.value)} required />
            </div>
            <div className="sm:col-span-3 space-y-1">
              <FieldLabel>Note (opt)</FieldLabel>
              <Input placeholder="e.g. Hevy tested 1RM" value={liftNotes} onChange={(e) => setLiftNotes(e.target.value)} />
            </div>
            <div className="sm:col-span-2 flex items-end">
              <Button type="submit" className="w-full"><Plus className="h-3.5 w-3.5" /> Add PR</Button>
            </div>
          </form>

          {lifts.length > 0 && (
            <ul className="divide-y divide-border rounded-lg border border-border text-xs">
              {lifts.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold capitalize">{l.lift_key}</span>
                    <Badge variant="primary" className="tabular-nums">{l.load_kg} kg</Badge>
                    <span className="text-muted-foreground tabular-nums">{l.date}</span>
                    {l.notes && <span className="text-muted-foreground">· {l.notes}</span>}
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground hover:text-danger"
                    onClick={() => removeRow("tested_prs", l.id, () => setLifts((p) => p.filter((x) => x.id !== l.id)))}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* 2. RUNNING PRs */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            Running PRs
          </CardTitle>
          <CardDescription>
            Targets require strictly under: 5K &lt; 25:00 · 10K &lt; 60:00 · HM &lt; 2:00:00 · Marathon &lt; 5:00:00
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {RACE_TARGETS.map((def) => {
              const matching = runs.filter((r) => r.distance_key === def.key);
              const best = matching.reduce<RunPr | null>(
                (acc, cur) => (!acc || cur.time_s < acc.time_s ? cur : acc),
                null
              );
              const status = !best
                ? "none"
                : best.time_s < def.targetTimeS
                ? "achieved"
                : best.time_s === def.targetTimeS
                ? "exact"
                : "progress";
              return (
                <div key={def.key} className="rounded-lg border border-border p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{def.label}</span>
                    <Badge variant={status === "achieved" ? "success" : status === "exact" ? "warning" : "outline"}>
                      &lt; {def.displayTarget}
                    </Badge>
                  </div>
                  <div className="text-xl font-semibold tabular-nums">
                    {best ? formatDuration(best.time_s) : "—"}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {status === "none" && "No PR logged yet"}
                    {status === "achieved" && `${def.subLabel} achieved · ${best!.date}`}
                    {status === "exact" && `Target reached, sub-target not yet reached`}
                    {status === "progress" && `${formatDuration(best!.time_s - def.targetTimeS)} above target · ${best!.date}`}
                  </div>
                </div>
              );
            })}
          </div>

          <form onSubmit={addRunPr} className="grid grid-cols-1 gap-2 sm:grid-cols-12 pt-1">
            <div className="sm:col-span-3 space-y-1">
              <FieldLabel>Distance</FieldLabel>
              <NativeSelect value={runDist} onChange={(e) => setRunDist(e.target.value)}>
                <option value="5k">5K</option>
                <option value="10k">10K</option>
                <option value="hm">Half Marathon</option>
                <option value="marathon">Marathon</option>
              </NativeSelect>
            </div>
            <div className="sm:col-span-2 space-y-1">
              <FieldLabel>Time (mm:ss or h:mm:ss)</FieldLabel>
              <Input placeholder="24:45" value={runTimeStr} onChange={(e) => setRunTimeStr(e.target.value)} required />
            </div>
            <div className="sm:col-span-2 space-y-1">
              <FieldLabel>Date</FieldLabel>
              <Input type="date" value={runDate} onChange={(e) => setRunDate(e.target.value)} required />
            </div>
            <div className="sm:col-span-3 space-y-1">
              <FieldLabel>Note / Strava link (opt)</FieldLabel>
              <Input placeholder="e.g. Race / TT" value={runNotes} onChange={(e) => setRunNotes(e.target.value)} />
            </div>
            <div className="sm:col-span-2 flex items-end">
              <Button type="submit" className="w-full"><Plus className="h-3.5 w-3.5" /> Add PR</Button>
            </div>
          </form>

          {runs.length > 0 && (
            <ul className="divide-y divide-border rounded-lg border border-border text-xs">
              {runs.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold uppercase">{r.distance_key === "hm" ? "Half Marathon" : r.distance_key}</span>
                    <Badge variant="primary" className="tabular-nums">{formatDuration(r.time_s)}</Badge>
                    <span className="text-muted-foreground tabular-nums">{r.date}</span>
                    {r.proof_notes && <span className="text-muted-foreground">· {r.proof_notes}</span>}
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground hover:text-danger"
                    onClick={() => removeRow("race_goal_proofs", r.id, () => setRuns((p) => p.filter((x) => x.id !== r.id)))}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* 3. BODY WEIGHT */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-primary" />
            Body Weight
          </CardTitle>
          <CardDescription>
            Target: 70 kg. Log whenever you weigh in — gaps never get filled in.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={addWeight} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <div className="sm:col-span-3 space-y-1">
              <FieldLabel>Weight (kg)</FieldLabel>
              <Input type="number" step="0.05" min="15" max="400" placeholder="74.2" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} required />
            </div>
            <div className="sm:col-span-3 space-y-1">
              <FieldLabel>Date</FieldLabel>
              <Input type="date" value={weightDate} onChange={(e) => setWeightDate(e.target.value)} required />
            </div>
            <div className="sm:col-span-4 space-y-1">
              <FieldLabel>Note (opt)</FieldLabel>
              <Input placeholder="Morning weigh-in" value={weightNotes} onChange={(e) => setWeightNotes(e.target.value)} />
            </div>
            <div className="sm:col-span-2 flex items-end">
              <Button type="submit" className="w-full"><Plus className="h-3.5 w-3.5" /> Save</Button>
            </div>
          </form>

          {weights.length > 0 && (
            <ul className="divide-y divide-border rounded-lg border border-border text-xs max-h-72 overflow-y-auto">
              {weights.map((w) => (
                <li key={w.id} className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold tabular-nums">{w.weight_kg} kg</span>
                    <span className="text-muted-foreground tabular-nums">{w.date}</span>
                    {w.notes && <span className="text-muted-foreground">· {w.notes}</span>}
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground hover:text-danger"
                    onClick={() => removeRow("body_measurements", w.id, () => setWeights((p) => p.filter((x) => x.id !== w.id)))}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
