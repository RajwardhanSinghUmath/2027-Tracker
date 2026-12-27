"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  Trash2,
  Copy,
  ArrowUp,
  ArrowDown,
  Award,
  Pencil,
  Save,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  calculateVolume,
  countHardSets,
  estimateOneRepMaxEpley,
  evaluateMainLiftTarget,
  formatWeight,
  MAIN_LIFT_TARGETS,
  summarizeHardSetsByMuscleGroup,
  type StrengthExerciseHistoryEntry,
  type WeightUnit,
} from "@/lib/domain/strength";
import { formatHoursMinutes, getWeekBounds } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea, NativeSelect, FieldLabel } from "@/components/ui/input";
import { Badge, ProgressBar } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { SyncBadge, type SyncState } from "@/components/ui/sync-badge";
import { EmptyState } from "@/components/ui/sync-badge";
import type { TestedPrRow, WorkoutLogRow, WorkoutTemplateRow } from "@/lib/types";

interface DraftSet {
  set_type: "warmup" | "working" | "drop" | "failure";
  is_hard_set: boolean;
  reps: number;
  load_kg: number;
  is_bodyweight: boolean;
  is_assisted: boolean;
  rpe: string;
  rir: string;
}

interface DraftExercise {
  exercise_name: string;
  muscle_group: string;
  superset_group: string;
  notes: string;
  sets: DraftSet[];
}

const MUSCLE_GROUPS = [
  "",
  "Chest",
  "Back",
  "Shoulders",
  "Quads",
  "Hamstrings",
  "Glutes",
  "Biceps",
  "Triceps",
  "Calves",
  "Abs / Core",
  "Forearms",
];

function emptySet(): DraftSet {
  return {
    set_type: "working",
    is_hard_set: true,
    reps: 8,
    load_kg: 0,
    is_bodyweight: false,
    is_assisted: false,
    rpe: "",
    rir: "",
  };
}

function emptyExercise(): DraftExercise {
  return {
    exercise_name: "",
    muscle_group: "",
    superset_group: "",
    notes: "",
    sets: [emptySet()],
  };
}

export function StrengthClient({
  userId,
  todayStr,
  weightUnit,
  initialDate,
  initialType,
  autoOpenNew,
  autoEditId,
  initialWorkouts,
  initialTemplates,
  initialPrs,
}: {
  userId: string;
  todayStr: string;
  weightUnit: WeightUnit;
  initialDate?: string;
  initialType?: WorkoutLogRow["workout_type"];
  autoOpenNew?: boolean;
  autoEditId?: string;
  initialWorkouts: WorkoutLogRow[];
  initialTemplates: WorkoutTemplateRow[];
  initialPrs: TestedPrRow[];
}) {
  const router = useRouter();
  const [workouts, setWorkouts] = React.useState<WorkoutLogRow[]>(initialWorkouts);
  const [templates, setTemplates] = React.useState<WorkoutTemplateRow[]>(initialTemplates);
  const [prs, setPrs] = React.useState<TestedPrRow[]>(initialPrs);
  const [syncState, setSyncState] = React.useState<SyncState>("idle");
  const [syncMsg, setSyncMsg] = React.useState<string | null>(null);

  // Builder state
  const [showBuilder, setShowBuilder] = React.useState(Boolean(autoOpenNew || autoEditId));
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [wDate, setWDate] = React.useState(initialDate || todayStr);
  const [wType, setWType] = React.useState<WorkoutLogRow["workout_type"]>(initialType || "push");
  const [wTitle, setWTitle] = React.useState("");
  const [wDurationMin, setWDurationMin] = React.useState("");
  const [wNotes, setWNotes] = React.useState("");
  const [exercises, setExercises] = React.useState<DraftExercise[]>([emptyExercise()]);

  // Tested PR dialog
  const [prOpen, setPrOpen] = React.useState(false);
  const [prLift, setPrLift] = React.useState<"bench" | "squat" | "deadlift">("bench");
  const [prDate, setPrDate] = React.useState(todayStr);
  const [prLoad, setPrLoad] = React.useState("");
  const [prNotes, setPrNotes] = React.useState("");

  // History filter
  const [historyFilter, setHistoryFilter] = React.useState("");

  // Load workout into editor helper
  const loadWorkoutIntoBuilder = React.useCallback((w: WorkoutLogRow, asCopy = false) => {
    setEditingId(asCopy ? null : w.id);
    setWDate(asCopy ? todayStr : w.date);
    setWType(w.workout_type);
    setWTitle(w.title ?? "");
    setWDurationMin(w.duration_s ? String(Math.round(w.duration_s / 60)) : "");
    setWNotes(asCopy ? "" : w.notes ?? "");
    setExercises(
      (w.workout_exercises ?? []).map((ex) => ({
        exercise_name: ex.exercise_name,
        muscle_group: ex.muscle_group ?? "",
        superset_group: ex.superset_group ?? "",
        notes: ex.notes ?? "",
        sets: (ex.workout_sets ?? []).map((s) => ({
          set_type: s.set_type,
          is_hard_set: s.is_hard_set,
          reps: s.reps,
          load_kg: Number(s.load_kg),
          is_bodyweight: s.is_bodyweight,
          is_assisted: s.is_assisted,
          rpe: s.rpe != null ? String(s.rpe) : "",
          rir: s.rir != null ? String(s.rir) : "",
        })),
      }))
    );
    setShowBuilder(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [todayStr]);

  React.useEffect(() => {
    if (autoEditId) {
      const target = initialWorkouts.find((w) => w.id === autoEditId);
      if (target) loadWorkoutIntoBuilder(target, false);
    }
  }, [autoEditId, initialWorkouts, loadWorkoutIntoBuilder]);

  // Flatten exercise history for Epley estimated 1RM evaluation
  const exerciseHistory: StrengthExerciseHistoryEntry[] = React.useMemo(() => {
    const out: StrengthExerciseHistoryEntry[] = [];
    for (const w of workouts) {
      for (const ex of w.workout_exercises ?? []) {
        out.push({
          date: w.date,
          workoutId: w.id,
          exerciseName: ex.exercise_name,
          muscleGroup: ex.muscle_group,
          sets: (ex.workout_sets ?? []).map((s) => ({
            ...s,
            load_kg: Number(s.load_kg),
          })),
        });
      }
    }
    return out;
  }, [workouts]);

  const liftEvaluations = React.useMemo(
    () =>
      MAIN_LIFT_TARGETS.map((def) =>
        evaluateMainLiftTarget(
          def.liftKey,
          def.targetKg,
          prs.map((p) => ({ ...p, load_kg: Number(p.load_kg) })),
          exerciseHistory
        )
      ),
    [prs, exerciseHistory]
  );

  // Weekly hard sets by muscle group (current Mon–Sun week)
  const { weekStart, weekEnd } = getWeekBounds(todayStr);
  const weeklyHardSets = React.useMemo(() => {
    const weekExercises = workouts
      .filter((w) => w.date >= weekStart && w.date <= weekEnd)
      .flatMap((w) =>
        (w.workout_exercises ?? []).map((ex) => ({
          muscle_group: ex.muscle_group,
          sets: (ex.workout_sets ?? []).map((s) => ({ ...s, load_kg: Number(s.load_kg) })),
        }))
      );
    return summarizeHardSetsByMuscleGroup(weekExercises);
  }, [workouts, weekStart, weekEnd]);

  function resetBuilder() {
    setEditingId(null);
    setWDate(todayStr);
    setWType("push");
    setWTitle("");
    setWDurationMin("");
    setWNotes("");
    setExercises([emptyExercise()]);
    setShowBuilder(false);
  }

  function moveExercise(index: number, dir: -1 | 1) {
    setExercises((prev) => {
      const next = [...prev];
      const target = index + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });
  }

  function updateSet(exIdx: number, setIdx: number, patch: Partial<DraftSet>) {
    setExercises((prev) =>
      prev.map((ex, i) =>
        i !== exIdx
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((s, j) => (j !== setIdx ? s : { ...s, ...patch })),
            }
      )
    );
  }

  async function saveWorkout(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = exercises.filter((ex) => ex.exercise_name.trim() && ex.sets.length > 0);
    if (cleaned.length === 0) {
      setSyncState("error");
      setSyncMsg("Add at least one named exercise with one set.");
      return;
    }

    setSyncState("syncing");
    setSyncMsg(null);
    const payload = {
      ...(editingId ? { id: editingId } : {}),
      date: wDate,
      workout_type: wType,
      title: wTitle.trim() || null,
      duration_s: wDurationMin ? Math.round(Number(wDurationMin) * 60) : null,
      status: "completed",
      notes: wNotes.trim() || null,
      exercises: cleaned.map((ex) => ({
        exercise_name: ex.exercise_name.trim(),
        muscle_group: ex.muscle_group || null,
        superset_group: ex.superset_group.trim() || null,
        notes: ex.notes.trim() || null,
        sets: ex.sets.map((s) => ({
          set_type: s.set_type,
          is_hard_set: s.set_type === "warmup" ? false : s.is_hard_set,
          reps: Number(s.reps),
          load_kg: Number(s.load_kg),
          is_bodyweight: s.is_bodyweight,
          is_assisted: s.is_assisted,
          rpe: s.rpe ? Number(s.rpe) : null,
          rir: s.rir !== "" ? Number(s.rir) : null,
        })),
      })),
    };

    const res = await fetch("/api/workouts", {
      method: editingId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      setSyncState("error");
      setSyncMsg(json.error ?? "Failed to save workout");
      return;
    }
    setSyncState("saved");
    setSyncMsg(editingId ? "Workout updated" : "Workout saved");
    resetBuilder();
    router.refresh();
  }

  async function saveAsTemplate() {
    const name = window.prompt("Template name (e.g. Push A):");
    if (!name?.trim()) return;
    const supabase = createClient();
    const { data, error } = await supabase
      .from("workout_templates")
      .insert({
        user_id: userId,
        name: name.trim(),
        workout_type: wType,
        exercises: exercises
          .filter((ex) => ex.exercise_name.trim())
          .map((ex) => ({
            exercise_name: ex.exercise_name.trim(),
            muscle_group: ex.muscle_group || null,
            superset_group: ex.superset_group || null,
            sets: ex.sets.map((s) => ({
              set_type: s.set_type,
              is_hard_set: s.set_type !== "warmup" && s.is_hard_set,
              reps: Number(s.reps),
              load_kg: Number(s.load_kg),
              is_bodyweight: s.is_bodyweight,
              is_assisted: s.is_assisted,
            })),
          })),
      })
      .select()
      .single();
    if (!error && data) {
      setTemplates((prev) => [...prev, data as WorkoutTemplateRow]);
      setSyncState("saved");
      setSyncMsg("Template saved");
    }
  }

  function applyTemplate(tpl: WorkoutTemplateRow) {
    setEditingId(null);
    setWType(tpl.workout_type);
    setWTitle(tpl.name);
    setExercises(
      tpl.exercises.map((ex) => ({
        exercise_name: ex.exercise_name,
        muscle_group: ex.muscle_group ?? "",
        superset_group: ex.superset_group ?? "",
        notes: "",
        sets: ex.sets.map((s) => ({
          ...s,
          rpe: "",
          rir: "",
        })),
      }))
    );
    setShowBuilder(true);
  }

  async function deleteWorkout(id: string) {
    if (!window.confirm("Delete this workout and all its sets? This cannot be undone.")) return;
    const res = await fetch(`/api/workouts?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      setWorkouts((prev) => prev.filter((w) => w.id !== id));
      setSyncState("saved");
      setSyncMsg("Workout deleted");
      router.refresh();
    }
  }

  async function saveTestedPr(e: React.FormEvent) {
    e.preventDefault();
    const load = Number(prLoad);
    if (!Number.isFinite(load) || load <= 0) return;
    const def = MAIN_LIFT_TARGETS.find((l) => l.liftKey === prLift)!;
    const supabase = createClient();
    const { data, error } = await supabase
      .from("tested_prs")
      .insert({
        user_id: userId,
        date: prDate,
        lift_key: prLift,
        exercise_name: def.label,
        load_kg: load,
        reps: 1,
        is_tested_1rm: true,
        notes: prNotes.trim() || null,
      })
      .select()
      .single();
    if (!error && data) {
      setPrs((prev) => [data as TestedPrRow, ...prev]);
      setPrOpen(false);
      setPrLoad("");
      setPrNotes("");
      setSyncState("saved");
      setSyncMsg("Tested 1RM recorded");
    }
  }

  const filteredHistory = React.useMemo(() => {
    const q = historyFilter.trim().toLowerCase();
    if (!q) return [];
    return exerciseHistory.filter((e) => e.exerciseName.toLowerCase().includes(q)).slice(0, 20);
  }, [exerciseHistory, historyFilter]);

  return (
    <div className="space-y-5">
      {/* Main Lift Targets (Tested 1RM strictly separate from Epley Est. 1RM) */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="text-sm font-semibold">2027 Strength Targets (Verified vs Estimated)</h2>
        <div className="flex items-center gap-2">
          <SyncBadge state={syncState} message={syncMsg} />
          <Dialog open={prOpen} onOpenChange={setPrOpen}>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline">
                <Award className="h-3.5 w-3.5" /> Log tested 1RM
              </Button>
            </DialogTrigger>
            <DialogContent
              title="Record verified tested 1RM"
              description="Only tested single-rep lifts mark strength targets achieved. Estimated 1RMs are shown separately."
            >
              <form onSubmit={saveTestedPr} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <FieldLabel>Lift</FieldLabel>
                    <NativeSelect
                      value={prLift}
                      onChange={(e) => setPrLift(e.target.value as "bench" | "squat" | "deadlift")}
                    >
                      <option value="bench">Bench Press (80 kg)</option>
                      <option value="squat">Squat (100 kg)</option>
                      <option value="deadlift">Deadlift (130 kg)</option>
                    </NativeSelect>
                  </div>
                  <div className="space-y-1">
                    <FieldLabel>Date</FieldLabel>
                    <Input type="date" value={prDate} onChange={(e) => setPrDate(e.target.value)} required />
                  </div>
                </div>
                <div className="space-y-1">
                  <FieldLabel>Tested 1RM load (kg)</FieldLabel>
                  <Input
                    type="number"
                    step="0.5"
                    min="1"
                    required
                    value={prLoad}
                    onChange={(e) => setPrLoad(e.target.value)}
                    placeholder="75"
                  />
                </div>
                <div className="space-y-1">
                  <FieldLabel>Notes (optional)</FieldLabel>
                  <Textarea value={prNotes} onChange={(e) => setPrNotes(e.target.value)} />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" onClick={() => setPrOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit">Save tested 1RM</Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
          <Button size="sm" onClick={() => setShowBuilder(true)}>
            <Plus className="h-3.5 w-3.5" /> New workout
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {liftEvaluations.map((ev) => (
          <Card key={ev.liftKey} className="p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">{ev.label}</span>
              <Badge variant={ev.isAchievedVerified ? "success" : "outline"}>
                Target {formatWeight(ev.targetKg, weightUnit)}
              </Badge>
            </div>
            <div>
              <div className="text-[11px] text-muted-foreground">Verified tested 1RM</div>
              <div className="text-2xl font-semibold tabular-nums">
                {ev.tested1rmKg !== null ? formatWeight(ev.tested1rmKg, weightUnit) : "Not tested"}
              </div>
              {ev.tested1rmDate && (
                <div className="text-[10px] text-muted-foreground">
                  {ev.tested1rmDate}
                  {ev.gapToTargetKg !== null && ev.gapToTargetKg > 0
                    ? ` · ${formatWeight(ev.gapToTargetKg, weightUnit)} to target`
                    : ""}
                </div>
              )}
            </div>
            <ProgressBar
              value={ev.tested1rmKg ?? 0}
              max={ev.targetKg}
              barClassName={ev.isAchievedVerified ? "bg-success" : "bg-primary"}
            />
            <div className="rounded-md bg-muted/50 px-2.5 py-1.5 text-[11px] text-muted-foreground">
              <span className="font-medium text-foreground">Est. 1RM (Epley):</span>{" "}
              {ev.estimated1rmKg !== null ? (
                <>
                  <span className="tabular-nums font-medium">
                    ~{formatWeight(ev.estimated1rmKg, weightUnit)}
                  </span>{" "}
                  ({ev.estimated1rmBasis}, {ev.estimated1rmDate})
                </>
              ) : (
                "No working sets logged"
              )}
            </div>
          </Card>
        ))}
      </div>

      {/* Templates row */}
      {templates.length > 0 && !showBuilder && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-muted-foreground">Start from template:</span>
          {templates.map((tpl) => (
            <Button key={tpl.id} size="sm" variant="secondary" onClick={() => applyTemplate(tpl)}>
              {tpl.name}
            </Button>
          ))}
        </div>
      )}

      {/* Workout Builder */}
      {showBuilder && (
        <Card className="border-primary/40">
          <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
            <div>
              <CardTitle>{editingId ? "Edit workout" : "Log strength workout"}</CardTitle>
              <CardDescription>
                Warm-up sets are excluded from hard-set counts and volume by default.
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" type="button" onClick={saveAsTemplate}>
                <Save className="h-3.5 w-3.5" /> Save template
              </Button>
              <Button size="sm" variant="ghost" type="button" onClick={resetBuilder}>
                Cancel
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveWorkout} className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="space-y-1">
                  <FieldLabel>Date</FieldLabel>
                  <Input type="date" value={wDate} onChange={(e) => setWDate(e.target.value)} required />
                </div>
                <div className="space-y-1">
                  <FieldLabel>Type</FieldLabel>
                  <NativeSelect
                    value={wType}
                    onChange={(e) => setWType(e.target.value as WorkoutLogRow["workout_type"])}
                  >
                    <option value="push">Push</option>
                    <option value="pull">Pull</option>
                    <option value="legs">Legs</option>
                    <option value="upper">Upper</option>
                    <option value="lower">Lower</option>
                    <option value="full_body">Full Body</option>
                    <option value="custom">Custom</option>
                  </NativeSelect>
                </div>
                <div className="space-y-1">
                  <FieldLabel>Title (opt)</FieldLabel>
                  <Input value={wTitle} onChange={(e) => setWTitle(e.target.value)} placeholder="Push A" />
                </div>
                <div className="space-y-1">
                  <FieldLabel>Duration min (opt)</FieldLabel>
                  <Input
                    type="number"
                    min="1"
                    max="480"
                    value={wDurationMin}
                    onChange={(e) => setWDurationMin(e.target.value)}
                    placeholder="65"
                  />
                </div>
              </div>

              <div className="space-y-3">
                {exercises.map((ex, exIdx) => (
                  <div key={exIdx} className="rounded-lg border border-border p-3 space-y-2.5 bg-muted/20">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-end">
                      <div className="sm:col-span-5 space-y-1">
                        <FieldLabel>Exercise #{exIdx + 1}</FieldLabel>
                        <Input
                          required
                          placeholder="e.g. Barbell Bench Press"
                          value={ex.exercise_name}
                          onChange={(e) =>
                            setExercises((prev) =>
                              prev.map((item, i) =>
                                i === exIdx ? { ...item, exercise_name: e.target.value } : item
                              )
                            )
                          }
                        />
                      </div>
                      <div className="sm:col-span-3 space-y-1">
                        <FieldLabel>Muscle group</FieldLabel>
                        <NativeSelect
                          value={ex.muscle_group}
                          onChange={(e) =>
                            setExercises((prev) =>
                              prev.map((item, i) =>
                                i === exIdx ? { ...item, muscle_group: e.target.value } : item
                              )
                            )
                          }
                        >
                          {MUSCLE_GROUPS.map((m) => (
                            <option key={m || "none"} value={m}>
                              {m || "Unassigned"}
                            </option>
                          ))}
                        </NativeSelect>
                      </div>
                      <div className="sm:col-span-2 space-y-1">
                        <FieldLabel>Superset</FieldLabel>
                        <Input
                          placeholder="A1"
                          value={ex.superset_group}
                          onChange={(e) =>
                            setExercises((prev) =>
                              prev.map((item, i) =>
                                i === exIdx ? { ...item, superset_group: e.target.value } : item
                              )
                            )
                          }
                        />
                      </div>
                      <div className="sm:col-span-2 flex items-center justify-end gap-1">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          onClick={() => moveExercise(exIdx, -1)}
                          disabled={exIdx === 0}
                          aria-label="Move up"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          onClick={() => moveExercise(exIdx, 1)}
                          disabled={exIdx === exercises.length - 1}
                          aria-label="Move down"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-muted-foreground hover:text-danger"
                          onClick={() =>
                            setExercises((prev) =>
                              prev.length === 1 ? prev : prev.filter((_, i) => i !== exIdx)
                            )
                          }
                          aria-label="Remove exercise"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-2 overflow-x-auto">
                      {ex.sets.map((s, sIdx) => {
                        const est1rm =
                          s.set_type !== "warmup" && !s.is_bodyweight && !s.is_assisted
                            ? estimateOneRepMaxEpley(Number(s.load_kg), Number(s.reps))
                            : null;
                        return (
                          <div
                            key={sIdx}
                            className="grid grid-cols-12 gap-1.5 items-center text-xs min-w-[540px]"
                          >
                            <span className="col-span-1 text-muted-foreground tabular-nums text-center">
                              {sIdx + 1}
                            </span>
                            <NativeSelect
                              className="col-span-2 h-8 text-xs"
                              value={s.set_type}
                              onChange={(e) => {
                                const t = e.target.value as DraftSet["set_type"];
                                updateSet(exIdx, sIdx, {
                                  set_type: t,
                                  is_hard_set: t !== "warmup",
                                });
                              }}
                            >
                              <option value="working">Working</option>
                              <option value="warmup">Warm-up</option>
                              <option value="drop">Drop</option>
                              <option value="failure">Failure</option>
                            </NativeSelect>
                            <Input
                              type="number"
                              step="0.5"
                              min="0"
                              className="col-span-2 h-8 text-xs tabular-nums"
                              placeholder="kg"
                              value={s.load_kg}
                              onChange={(e) =>
                                updateSet(exIdx, sIdx, { load_kg: Number(e.target.value) })
                              }
                            />
                            <Input
                              type="number"
                              min="1"
                              className="col-span-1 h-8 text-xs tabular-nums"
                              placeholder="reps"
                              value={s.reps}
                              onChange={(e) =>
                                updateSet(exIdx, sIdx, { reps: Number(e.target.value) })
                              }
                            />
                            <Input
                              type="number"
                              step="0.5"
                              min="1"
                              max="10"
                              className="col-span-1 h-8 text-xs tabular-nums"
                              placeholder="RPE"
                              value={s.rpe}
                              onChange={(e) => updateSet(exIdx, sIdx, { rpe: e.target.value })}
                            />
                            <label className="col-span-1 flex items-center justify-center gap-1 text-[10px] text-muted-foreground cursor-pointer">
                              <input
                                type="checkbox"
                                checked={s.is_bodyweight}
                                onChange={(e) =>
                                  updateSet(exIdx, sIdx, { is_bodyweight: e.target.checked })
                                }
                              />
                              BW
                            </label>
                            <label className="col-span-2 flex items-center gap-1 text-[10px] text-muted-foreground cursor-pointer">
                              <input
                                type="checkbox"
                                disabled={s.set_type === "warmup"}
                                checked={s.set_type !== "warmup" && s.is_hard_set}
                                onChange={(e) =>
                                  updateSet(exIdx, sIdx, { is_hard_set: e.target.checked })
                                }
                              />
                              Hard set
                            </label>
                            <span className="col-span-1 text-[10px] text-muted-foreground tabular-nums text-right">
                              {est1rm ? `~${est1rm}` : "—"}
                            </span>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="col-span-1 h-7 w-7 text-muted-foreground hover:text-danger"
                              onClick={() =>
                                setExercises((prev) =>
                                  prev.map((item, i) =>
                                    i !== exIdx
                                      ? item
                                      : {
                                          ...item,
                                          sets:
                                            item.sets.length === 1
                                              ? item.sets
                                              : item.sets.filter((_, j) => j !== sIdx),
                                        }
                                  )
                                )
                              }
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        );
                      })}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs"
                        onClick={() =>
                          setExercises((prev) =>
                            prev.map((item, i) =>
                              i !== exIdx
                                ? item
                                : {
                                    ...item,
                                    sets: [
                                      ...item.sets,
                                      { ...item.sets[item.sets.length - 1]!, set_type: "working", is_hard_set: true },
                                    ],
                                  }
                            )
                          )
                        }
                      >
                        <Plus className="h-3 w-3" /> Add set
                      </Button>
                    </div>
                  </div>
                ))}

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setExercises((prev) => [...prev, emptyExercise()])}
                >
                  <Plus className="h-3.5 w-3.5" /> Add exercise
                </Button>
              </div>

              <div className="space-y-1">
                <FieldLabel>Workout notes (optional)</FieldLabel>
                <Textarea value={wNotes} onChange={(e) => setWNotes(e.target.value)} />
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={resetBuilder}>
                  Cancel
                </Button>
                <Button type="submit">{editingId ? "Update workout" : "Save workout"}</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Weekly Hard Sets by Muscle Group + Exercise History Lookup */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Weekly hard sets by muscle group</CardTitle>
            <CardDescription>
              {weekStart} – {weekEnd} · Excludes warm-ups & unchecked sets
            </CardDescription>
          </CardHeader>
          <CardContent>
            {Object.keys(weeklyHardSets).length === 0 ? (
              <p className="text-xs text-muted-foreground">No hard sets logged this week.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {Object.entries(weeklyHardSets).map(([group, count]) => (
                  <div
                    key={group}
                    className="flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-xs"
                  >
                    <span className="font-medium">{group}</span>
                    <Badge variant="primary" className="tabular-nums">
                      {count} sets
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Exercise history lookup</CardTitle>
            <CardDescription>Search any exercise to see progression & Epley est. 1RM</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input
              placeholder="Search exercise name (e.g. bench, squat)…"
              value={historyFilter}
              onChange={(e) => setHistoryFilter(e.target.value)}
            />
            {historyFilter.trim() && (
              filteredHistory.length === 0 ? (
                <p className="text-xs text-muted-foreground">No matching exercise logs found.</p>
              ) : (
                <ul className="space-y-2 max-h-56 overflow-y-auto">
                  {filteredHistory.map((h, i) => (
                    <li key={i} className="rounded-lg border border-border px-3 py-2 text-xs">
                      <div className="flex justify-between font-medium">
                        <span>{h.exerciseName}</span>
                        <span className="tabular-nums text-muted-foreground">{h.date}</span>
                      </div>
                      <div className="mt-1 text-muted-foreground tabular-nums">
                        {h.sets
                          .filter((s) => s.set_type !== "warmup")
                          .map((s) => (s.is_bodyweight ? `BW×${s.reps}` : `${s.load_kg}×${s.reps}`))
                          .join(" · ") || "Warm-up sets only"}
                      </div>
                    </li>
                  ))}
                </ul>
              )
            )}
          </CardContent>
        </Card>
      </div>

      {/* Workout Log History */}
      <Card>
        <CardHeader>
          <CardTitle>Recent workouts ({workouts.length})</CardTitle>
          <CardDescription>Duplicate any session as a starting template or edit/delete.</CardDescription>
        </CardHeader>
        <CardContent>
          {workouts.length === 0 ? (
            <EmptyState
              title="No workouts logged yet"
              description="Log your first Push, Pull, or Legs session to start tracking strength progression."
              action={
                <Button size="sm" onClick={() => setShowBuilder(true)}>
                  <Plus className="h-3.5 w-3.5" /> Log workout
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              {workouts.map((w) => {
                const allSets = (w.workout_exercises ?? []).flatMap((ex) =>
                  (ex.workout_sets ?? []).map((s) => ({ ...s, load_kg: Number(s.load_kg) }))
                );
                const vol = calculateVolume(allSets);
                return (
                  <div key={w.id} className="rounded-lg border border-border p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm capitalize">
                            {w.title || w.workout_type}
                          </span>
                          <Badge variant="outline" className="capitalize">
                            {w.workout_type}
                          </Badge>
                          <span className="text-xs text-muted-foreground tabular-nums">{w.date}</span>
                          {w.duration_s && (
                            <span className="text-xs text-muted-foreground">
                              · {formatHoursMinutes(w.duration_s)}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 text-[11px] text-muted-foreground tabular-nums">
                          {vol.hardSets} hard set(s)
                          {vol.loadedVolumeKg > 0 ? ` · ${vol.loadedVolumeKg} kg loaded volume` : ""}
                          {vol.bodyweightReps > 0 ? ` · ${vol.bodyweightReps} BW reps` : ""}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          title="Duplicate as new workout"
                          onClick={() => loadWorkoutIntoBuilder(w, true)}
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          title="Edit workout"
                          onClick={() => loadWorkoutIntoBuilder(w, false)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-muted-foreground hover:text-danger"
                          title="Delete workout"
                          onClick={() => deleteWorkout(w.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                    <ul className="space-y-1 text-xs text-muted-foreground">
                      {(w.workout_exercises ?? []).map((ex) => {
                        const hard = countHardSets(
                          (ex.workout_sets ?? []).map((s) => ({ ...s, load_kg: Number(s.load_kg) }))
                        );
                        return (
                          <li key={ex.id} className="flex justify-between gap-2">
                            <span className="text-foreground font-medium">
                              {ex.superset_group ? `[${ex.superset_group}] ` : ""}
                              {ex.exercise_name}
                            </span>
                            <span className="tabular-nums text-right">
                              {hard} hard ·{" "}
                              {(ex.workout_sets ?? [])
                                .map((s) =>
                                  `${s.set_type === "warmup" ? "W:" : ""}${s.is_bodyweight ? "BW" : s.load_kg}×${s.reps}`
                                )
                                .join(", ")}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
