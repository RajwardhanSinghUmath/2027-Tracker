"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Footprints,
  Dumbbell,
  Activity,
  Briefcase,
  Scale,
  Plus,
  Play,
  Pause,
  Square,
  Check,
  Clock,
  CalendarDays,
  AlertTriangle,
  ArrowRight,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  addDays,
  DAY_NAMES,
  formatDisplayDate,
  formatDuration,
  formatHoursMinutes,
  getIsoDayOfWeek,
  parseDurationToSeconds,
} from "@/lib/dates";
import { formatDistance, formatPace } from "@/lib/domain/running";
import { getResolvedStepForDate } from "@/lib/domain/steps";
import { CAREER_CATEGORIES, getCategoryLabel } from "@/lib/domain/career";
import { formatNumber, formatSignedNumber, cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea, NativeSelect, FieldLabel } from "@/components/ui/input";
import { Badge, ProgressBar } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { SyncBadge, type SyncState } from "@/components/ui/sync-badge";
import type {
  BodyMeasurementRow,
  CareerGoalRow,
  CareerSessionRow,
  CareerTaskRow,
  ChecklistItemConfig,
  DailyLogRow,
  FocusTimerRow,
  RunLogRow,
  ScheduleException,
  StepLogRow,
  UserSettings,
  WeeklyScheduleSlot,
  WorkoutLogRow,
} from "@/lib/types";

interface TodayClientProps {
  userId: string;
  todayStr: string;
  selectedDate: string;
  settings: UserSettings | null;
  initialSteps: StepLogRow[];
  initialDailyLog: DailyLogRow | null;
  initialBodyMeasurement: BodyMeasurementRow | null;
  latestWeight: { date: string; weight_kg: number } | null;
  scheduleSlot: WeeklyScheduleSlot | null;
  scheduleException: ScheduleException | null;
  initialWorkouts: WorkoutLogRow[];
  initialRuns: RunLogRow[];
  initialTasks: CareerTaskRow[];
  initialSessions: CareerSessionRow[];
  careerGoals: CareerGoalRow[];
  initialTimer: FocusTimerRow | null;
}

const DEFAULT_CHECKLIST: ChecklistItemConfig[] = [
  { id: "steps", label: "Steps logged", enabled: true, optional: false },
  { id: "lift", label: "Planned lift logged", enabled: true, optional: false },
  { id: "run", label: "Planned run logged", enabled: true, optional: false },
  { id: "career", label: "Career task or session logged", enabled: true, optional: false },
  { id: "weight", label: "Body weight logged", enabled: true, optional: true },
  { id: "reflection", label: "Daily reflection", enabled: true, optional: true },
];

export function TodayClient(props: TodayClientProps) {
  const router = useRouter();
  const {
    userId,
    todayStr,
    selectedDate,
    settings,
    scheduleSlot,
    scheduleException,
    latestWeight,
  } = props;

  const stepTarget = settings?.daily_step_target ?? 15000;
  const distanceUnit = settings?.distance_unit ?? "km";
  const checklistConfig =
    settings?.daily_checklist_config && settings.daily_checklist_config.length > 0
      ? settings.daily_checklist_config
      : DEFAULT_CHECKLIST;

  const [syncState, setSyncState] = React.useState<SyncState>("idle");
  const [syncMsg, setSyncMsg] = React.useState<string | null>(null);

  // Steps state
  const [stepRows, setStepRows] = React.useState<StepLogRow[]>(props.initialSteps);
  const resolvedStep = React.useMemo(() => getResolvedStepForDate(stepRows), [stepRows]);
  const [stepsInput, setStepsInput] = React.useState<string>(
    resolvedStep ? String(resolvedStep.steps) : ""
  );
  const [stepsSaving, setStepsSaving] = React.useState(false);

  // Body weight state (never copies yesterday's weight into today!)
  const [bodyRow, setBodyRow] = React.useState<BodyMeasurementRow | null>(
    props.initialBodyMeasurement
  );
  const [weightInput, setWeightInput] = React.useState<string>(
    props.initialBodyMeasurement?.weight_kg != null
      ? String(props.initialBodyMeasurement.weight_kg)
      : ""
  );
  const [weightSaving, setWeightSaving] = React.useState(false);

  // Daily log / reflection / optional check-in
  const [dailyLog, setDailyLog] = React.useState<DailyLogRow | null>(props.initialDailyLog);
  const [reflection, setReflection] = React.useState(props.initialDailyLog?.reflection ?? "");
  const [energy, setEnergy] = React.useState<string>(
    props.initialDailyLog?.energy != null ? String(props.initialDailyLog.energy) : ""
  );
  const [mood, setMood] = React.useState<string>(
    props.initialDailyLog?.mood != null ? String(props.initialDailyLog.mood) : ""
  );
  const [sleepHrs, setSleepHrs] = React.useState<string>(
    props.initialDailyLog?.sleep_minutes != null
      ? String(Math.round((props.initialDailyLog.sleep_minutes / 60) * 10) / 10)
      : ""
  );
  const [soreness, setSoreness] = React.useState<string>(
    props.initialDailyLog?.soreness != null ? String(props.initialDailyLog.soreness) : ""
  );
  const [calories, setCalories] = React.useState<string>(
    props.initialDailyLog?.calories != null ? String(props.initialDailyLog.calories) : ""
  );
  const [proteinG, setProteinG] = React.useState<string>(
    props.initialDailyLog?.protein_g != null ? String(props.initialDailyLog.protein_g) : ""
  );
  const [showOptionalMetrics, setShowOptionalMetrics] = React.useState(false);

  // Workouts & runs
  const [workouts] = React.useState<WorkoutLogRow[]>(props.initialWorkouts);
  const [runs, setRuns] = React.useState<RunLogRow[]>(props.initialRuns);

  // Quick run dialog state
  const [runDialogOpen, setRunDialogOpen] = React.useState(false);
  const [runType, setRunType] = React.useState<RunLogRow["run_type"]>(
    scheduleSlot?.run_type ?? "easy"
  );
  const [runOptional, setRunOptional] = React.useState<boolean>(
    scheduleSlot?.run_is_optional ?? false
  );
  const [runDistanceKm, setRunDistanceKm] = React.useState("");
  const [runDurationStr, setRunDurationStr] = React.useState("");
  const [runNotes, setRunNotes] = React.useState("");
  const [runSaving, setRunSaving] = React.useState(false);

  // Career tasks & sessions
  const [tasks, setTasks] = React.useState<CareerTaskRow[]>(props.initialTasks);
  const [sessions, setSessions] = React.useState<CareerSessionRow[]>(props.initialSessions);
  const [newTaskTitle, setNewTaskTitle] = React.useState("");
  const [newTaskCategory, setNewTaskCategory] = React.useState("dsa");
  const [sessionDialogOpen, setSessionDialogOpen] = React.useState(false);
  const [sessTopic, setSessTopic] = React.useState("");
  const [sessCategory, setSessCategory] = React.useState("dsa");
  const [sessMinutes, setSessMinutes] = React.useState("45");
  const [sessNotes, setSessNotes] = React.useState("");

  // Persistent Focus Timer (backed by focus_timers table)
  const [timer, setTimer] = React.useState<FocusTimerRow | null>(props.initialTimer);
  const [timerTopic, setTimerTopic] = React.useState(props.initialTimer?.topic ?? "");
  const [timerCategory, setTimerCategory] = React.useState(props.initialTimer?.category ?? "dsa");
  const [elapsedDisplay, setElapsedDisplay] = React.useState(0);

  // Sync props on date navigation
  React.useEffect(() => {
    setStepRows(props.initialSteps);
    const rs = getResolvedStepForDate(props.initialSteps);
    setStepsInput(rs ? String(rs.steps) : "");
    setBodyRow(props.initialBodyMeasurement);
    setWeightInput(
      props.initialBodyMeasurement?.weight_kg != null
        ? String(props.initialBodyMeasurement.weight_kg)
        : ""
    );
    setDailyLog(props.initialDailyLog);
    setReflection(props.initialDailyLog?.reflection ?? "");
    setEnergy(props.initialDailyLog?.energy != null ? String(props.initialDailyLog.energy) : "");
    setMood(props.initialDailyLog?.mood != null ? String(props.initialDailyLog.mood) : "");
    setSleepHrs(
      props.initialDailyLog?.sleep_minutes != null
        ? String(Math.round((props.initialDailyLog.sleep_minutes / 60) * 10) / 10)
        : ""
    );
    setSoreness(
      props.initialDailyLog?.soreness != null ? String(props.initialDailyLog.soreness) : ""
    );
    setCalories(
      props.initialDailyLog?.calories != null ? String(props.initialDailyLog.calories) : ""
    );
    setProteinG(
      props.initialDailyLog?.protein_g != null ? String(props.initialDailyLog.protein_g) : ""
    );
    setRuns(props.initialRuns);
    setTasks(props.initialTasks);
    setSessions(props.initialSessions);
    setSyncState("idle");
    setSyncMsg(null);
  }, [props.selectedDate, props.initialSteps, props.initialBodyMeasurement, props.initialDailyLog, props.initialRuns, props.initialTasks, props.initialSessions]);

  // Tick timer live while running
  React.useEffect(() => {
    const compute = () => {
      if (!timer) return 0;
      const base = timer.accumulated_s ?? 0;
      if (timer.is_running && timer.started_at) {
        const delta = Math.max(
          0,
          Math.floor((Date.now() - new Date(timer.started_at).getTime()) / 1000)
        );
        return base + delta;
      }
      return base;
    };
    setElapsedDisplay(compute());
    if (!timer?.is_running) return;
    const id = setInterval(() => setElapsedDisplay(compute()), 1000);
    return () => clearInterval(id);
  }, [timer]);

  function markSync(state: SyncState, msg?: string) {
    setSyncState(state);
    setSyncMsg(msg ?? null);
  }

  function navigateDate(next: string) {
    router.push(`/today?date=${next}`);
  }

  async function saveSteps(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = stepsInput.replace(/,/g, "").trim();
    if (!cleaned) return;
    const parsed = Number(cleaned);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 250000) {
      markSync("error", "Enter a whole number 0–250,000");
      return;
    }

    setStepsSaving(true);
    markSync("syncing");
    try {
      const manualRow = stepRows.find((r) => r.source === "manual");
      const res = await fetch("/api/steps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedDate,
          steps: parsed,
          source: "manual",
          version: manualRow?.version,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        markSync("error", json.error ?? "Failed to save steps");
        return;
      }
      setStepRows((prev) => {
        const rest = prev.filter((r) => r.source !== "manual");
        return [json.data as StepLogRow, ...rest];
      });
      markSync("saved", "Steps saved");
      router.refresh();
    } catch {
      markSync("error", "Network error saving steps");
    } finally {
      setStepsSaving(false);
    }
  }

  async function saveWeight(e: React.FormEvent) {
    e.preventDefault();
    const val = Number(weightInput.trim());
    if (!Number.isFinite(val) || val < 15 || val > 400) {
      markSync("error", "Enter a valid weight in kg (15–400)");
      return;
    }
    setWeightSaving(true);
    markSync("syncing");
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("body_measurements")
        .upsert(
          {
            user_id: userId,
            date: selectedDate,
            weight_kg: val,
            measured_at: new Date().toISOString(),
            version: (bodyRow?.version ?? 0) + 1,
          },
          { onConflict: "user_id,date" }
        )
        .select()
        .single();
      if (error) {
        markSync("error", error.message);
        return;
      }
      setBodyRow(data as BodyMeasurementRow);
      markSync("saved", "Weight saved");
      router.refresh();
    } finally {
      setWeightSaving(false);
    }
  }

  async function upsertDailyLog(patch: Partial<DailyLogRow>) {
    markSync("syncing");
    const supabase = createClient();
    const payload = {
      user_id: userId,
      date: selectedDate,
      planned_lift_status: patch.planned_lift_status ?? dailyLog?.planned_lift_status ?? "not_scheduled",
      planned_run_status: patch.planned_run_status ?? dailyLog?.planned_run_status ?? "not_scheduled",
      linked_workout_id: patch.linked_workout_id !== undefined ? patch.linked_workout_id : dailyLog?.linked_workout_id ?? null,
      linked_run_id: patch.linked_run_id !== undefined ? patch.linked_run_id : dailyLog?.linked_run_id ?? null,
      energy: patch.energy !== undefined ? patch.energy : dailyLog?.energy ?? null,
      mood: patch.mood !== undefined ? patch.mood : dailyLog?.mood ?? null,
      sleep_minutes: patch.sleep_minutes !== undefined ? patch.sleep_minutes : dailyLog?.sleep_minutes ?? null,
      soreness: patch.soreness !== undefined ? patch.soreness : dailyLog?.soreness ?? null,
      calories: patch.calories !== undefined ? patch.calories : dailyLog?.calories ?? null,
      protein_g: patch.protein_g !== undefined ? patch.protein_g : dailyLog?.protein_g ?? null,
      reflection: patch.reflection !== undefined ? patch.reflection : dailyLog?.reflection ?? null,
      checklist_state: patch.checklist_state ?? dailyLog?.checklist_state ?? {},
      version: (dailyLog?.version ?? 0) + 1,
    };

    const { data, error } = await supabase
      .from("daily_logs")
      .upsert(payload, { onConflict: "user_id,date" })
      .select()
      .single();

    if (error) {
      markSync("error", error.message);
      return;
    }
    setDailyLog(data as DailyLogRow);
    markSync("saved");
  }

  async function saveReflection() {
    await upsertDailyLog({
      reflection: reflection.trim() || null,
      energy: energy ? Number(energy) : null,
      mood: mood ? Number(mood) : null,
      sleep_minutes: sleepHrs ? Math.round(Number(sleepHrs) * 60) : null,
      soreness: soreness ? Number(soreness) : null,
      calories: calories ? Math.round(Number(calories)) : null,
      protein_g: proteinG ? Number(proteinG) : null,
    });
  }

  async function handleQuickRun(e: React.FormEvent) {
    e.preventDefault();
    const distKm = Number(runDistanceKm);
    const durS = parseDurationToSeconds(runDurationStr);
    if (!Number.isFinite(distKm) || distKm <= 0) {
      markSync("error", "Run distance must be greater than 0 km");
      return;
    }
    if (!durS) {
      markSync("error", "Enter duration as mm:ss or hh:mm:ss");
      return;
    }
    setRunSaving(true);
    markSync("syncing");
    try {
      const res = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedDate,
          run_type: runType,
          is_optional: runOptional,
          is_planned: false,
          distance_m: Math.round(distKm * 1000),
          elapsed_time_s: durS,
          notes: runNotes.trim() || null,
          source: "manual",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        markSync("error", json.error ?? "Failed to log run");
        return;
      }
      setRuns((prev) => [json.data as RunLogRow, ...prev]);
      setRunDialogOpen(false);
      setRunDistanceKm("");
      setRunDurationStr("");
      setRunNotes("");
      markSync("saved", "Run logged");
      router.refresh();
    } finally {
      setRunSaving(false);
    }
  }

  async function handleAddTask(e: React.FormEvent) {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    markSync("syncing");
    const supabase = createClient();
    const { data, error } = await supabase
      .from("career_tasks")
      .insert({
        user_id: userId,
        title: newTaskTitle.trim(),
        category: newTaskCategory,
        due_date: selectedDate,
        priority: "high",
        status: "not_started",
      })
      .select()
      .single();
    if (error) {
      markSync("error", error.message);
      return;
    }
    setTasks((prev) => [data as CareerTaskRow, ...prev]);
    setNewTaskTitle("");
    markSync("saved", "Task added");
  }

  async function toggleTaskComplete(task: CareerTaskRow) {
    const nextStatus = task.status === "completed" ? "not_started" : "completed";
    markSync("syncing");
    const supabase = createClient();
    const { data, error } = await supabase
      .from("career_tasks")
      .update({
        status: nextStatus,
        completed_at: nextStatus === "completed" ? new Date().toISOString() : null,
      })
      .eq("id", task.id)
      .eq("user_id", userId)
      .select()
      .single();
    if (error) {
      markSync("error", error.message);
      return;
    }
    setTasks((prev) => prev.map((t) => (t.id === task.id ? (data as CareerTaskRow) : t)));
    markSync("saved");
  }

  async function deferTask(task: CareerTaskRow) {
    const tomorrow = addDays(selectedDate, 1);
    markSync("syncing");
    const supabase = createClient();
    const { error } = await supabase
      .from("career_tasks")
      .update({ due_date: tomorrow })
      .eq("id", task.id)
      .eq("user_id", userId);
    if (error) {
      markSync("error", error.message);
      return;
    }
    setTasks((prev) => prev.filter((t) => t.id !== task.id));
    markSync("saved", "Deferred to next day");
  }

  async function handleLogCareerSession(e: React.FormEvent) {
    e.preventDefault();
    const mins = Number(sessMinutes);
    if (!sessTopic.trim() || !Number.isFinite(mins) || mins < 1) {
      markSync("error", "Enter a topic and positive duration");
      return;
    }
    markSync("syncing");
    const supabase = createClient();
    const { data, error } = await supabase
      .from("career_sessions")
      .insert({
        user_id: userId,
        date: selectedDate,
        duration_s: Math.round(mins * 60),
        category: sessCategory,
        topic: sessTopic.trim(),
        notes: sessNotes.trim() || null,
      })
      .select()
      .single();
    if (error) {
      markSync("error", error.message);
      return;
    }
    setSessions((prev) => [data as CareerSessionRow, ...prev]);
    setSessionDialogOpen(false);
    setSessTopic("");
    setSessNotes("");
    markSync("saved", "Session logged");
  }

  // Persistent timer controls
  async function startOrResumeTimer() {
    markSync("syncing");
    const supabase = createClient();
    const { data, error } = await supabase
      .from("focus_timers")
      .upsert(
        {
          user_id: userId,
          category: timerCategory,
          topic: timerTopic.trim() || "Focused study",
          is_running: true,
          started_at: new Date().toISOString(),
          accumulated_s: timer?.accumulated_s ?? 0,
        },
        { onConflict: "user_id" }
      )
      .select()
      .single();
    if (error) {
      markSync("error", error.message);
      return;
    }
    setTimer(data as FocusTimerRow);
    markSync("saved", "Timer running");
  }

  async function pauseTimer() {
    if (!timer || !timer.is_running || !timer.started_at) return;
    markSync("syncing");
    const delta = Math.max(
      0,
      Math.floor((Date.now() - new Date(timer.started_at).getTime()) / 1000)
    );
    const total = (timer.accumulated_s ?? 0) + delta;
    const supabase = createClient();
    const { data, error } = await supabase
      .from("focus_timers")
      .update({
        is_running: false,
        started_at: null,
        accumulated_s: total,
      })
      .eq("user_id", userId)
      .select()
      .single();
    if (error) {
      markSync("error", error.message);
      return;
    }
    setTimer(data as FocusTimerRow);
    markSync("saved", "Timer paused");
  }

  async function stopAndSaveTimer() {
    if (!timer) return;
    const durationS = Math.max(60, elapsedDisplay);
    markSync("syncing");
    const supabase = createClient();
    const { data: sessionData, error: sErr } = await supabase
      .from("career_sessions")
      .insert({
        user_id: userId,
        date: selectedDate,
        duration_s: durationS,
        category: timer.category || timerCategory,
        topic: timer.topic || timerTopic || "Focused study",
      })
      .select()
      .single();
    if (sErr) {
      markSync("error", sErr.message);
      return;
    }
    await supabase
      .from("focus_timers")
      .update({ is_running: false, started_at: null, accumulated_s: 0, topic: "" })
      .eq("user_id", userId);
    setTimer(null);
    setTimerTopic("");
    setElapsedDisplay(0);
    setSessions((prev) => [sessionData as CareerSessionRow, ...prev]);
    markSync("saved", "Timer session saved");
  }

  // Compute planned vs actual checklist status transparently
  const dow = getIsoDayOfWeek(selectedDate);
  const isLiftScheduled =
    !scheduleException && Boolean(scheduleSlot && !scheduleSlot.is_rest_day && scheduleSlot.lift_type);
  const isRunScheduled = !scheduleException && Boolean(scheduleSlot?.run_type);
  const isRunOptional = Boolean(scheduleSlot?.run_is_optional);

  const stepDiff = resolvedStep ? resolvedStep.steps - stepTarget : null;
  const totalCareerSecondsToday = sessions.reduce((acc, s) => acc + s.duration_s, 0);

  function getChecklistItemStatus(item: ChecklistItemConfig): {
    label: string;
    variant: "success" | "warning" | "default" | "outline" | "danger";
  } {
    if (item.id === "steps") {
      if (resolvedStep) return { label: "Completed", variant: "success" };
      return { label: "Not logged", variant: "outline" };
    }
    if (item.id === "lift") {
      if (scheduleException || !isLiftScheduled) {
        return { label: scheduleException ? "Exception" : "Rest / Not scheduled", variant: "default" };
      }
      if (workouts.length > 0) return { label: "Completed", variant: "success" };
      if (dailyLog?.planned_lift_status === "skipped") return { label: "Skipped", variant: "warning" };
      if (dailyLog?.planned_lift_status === "rest") return { label: "Rest day", variant: "default" };
      return { label: "Not logged", variant: "outline" };
    }
    if (item.id === "run") {
      if (scheduleException || !isRunScheduled) {
        return { label: "Not scheduled", variant: "default" };
      }
      if (runs.length > 0) return { label: "Completed", variant: "success" };
      if (isRunOptional) return { label: "Optional (not logged)", variant: "default" };
      if (dailyLog?.planned_run_status === "skipped") return { label: "Skipped", variant: "warning" };
      return { label: "Not logged", variant: "outline" };
    }
    if (item.id === "career") {
      const doneTask = tasks.some((t) => t.status === "completed");
      if (sessions.length > 0 || doneTask) return { label: "Completed", variant: "success" };
      return { label: "Not logged", variant: "outline" };
    }
    if (item.id === "weight") {
      if (bodyRow?.weight_kg != null) return { label: "Completed", variant: "success" };
      return { label: "Optional", variant: "default" };
    }
    if (item.id === "reflection") {
      if (dailyLog?.reflection?.trim()) return { label: "Completed", variant: "success" };
      return { label: "Optional", variant: "default" };
    }
    // Custom checklist item
    const customState = dailyLog?.checklist_state?.[item.id];
    if (customState === "completed") return { label: "Completed", variant: "success" };
    if (customState === "skipped") return { label: "Skipped", variant: "warning" };
    if (customState === "na") return { label: "Not applicable", variant: "default" };
    return { label: item.optional ? "Optional" : "Not logged", variant: "outline" };
  }

  return (
    <div className="space-y-5">
      {/* Top Date Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
              {selectedDate === todayStr ? "Today" : DAY_NAMES[dow]}
            </h1>
            <SyncBadge state={syncState} message={syncMsg} />
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            {formatDisplayDate(selectedDate, {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}{" "}
            · Asia/Kolkata
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <Button
            variant="outline"
            size="icon"
            aria-label="Previous day"
            onClick={() => navigateDate(addDays(selectedDate, -1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Input
            type="date"
            aria-label="Select date"
            value={selectedDate}
            onChange={(e) => e.target.value && navigateDate(e.target.value)}
            className="w-[148px] tabular-nums"
          />
          <Button
            variant="outline"
            size="icon"
            aria-label="Next day"
            onClick={() => navigateDate(addDays(selectedDate, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          {selectedDate !== todayStr && (
            <Button variant="secondary" size="sm" onClick={() => navigateDate(todayStr)}>
              Today
            </Button>
          )}
        </div>
      </div>

      {/* Schedule Exception Banner if present */}
      {scheduleException && (
        <div className="flex items-center gap-2.5 rounded-xl border border-warning/30 bg-warning/10 px-4 py-2.5 text-xs">
          <AlertTriangle className="h-4 w-4 text-warning shrink-0" />
          <div>
            <span className="font-semibold capitalize">{scheduleException.exception_type} day</span>
            {scheduleException.notes ? ` — ${scheduleException.notes}` : ". Planned sessions paused for this date."}
          </div>
        </div>
      )}

      {/* Quick-add bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <Button size="sm" variant="outline" asChild>
          <Link href={`/training/strength?date=${selectedDate}&new=1`}>
            <Plus className="h-3.5 w-3.5" /> Log workout
          </Link>
        </Button>
        <Dialog open={runDialogOpen} onOpenChange={setRunDialogOpen}>
          <DialogTrigger asChild>
            <Button size="sm" variant="outline">
              <Plus className="h-3.5 w-3.5" /> Log run
            </Button>
          </DialogTrigger>
          <DialogContent
            title="Quick log run"
            description={`Actual completed run for ${selectedDate}. Planned runs are not counted in mileage.`}
          >
            <form onSubmit={handleQuickRun} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <FieldLabel>Run type</FieldLabel>
                  <NativeSelect
                    value={runType}
                    onChange={(e) => setRunType(e.target.value as RunLogRow["run_type"])}
                  >
                    <option value="threshold">Threshold</option>
                    <option value="intervals">Intervals</option>
                    <option value="long">Long Run</option>
                    <option value="easy">Easy</option>
                    <option value="tempo">Tempo</option>
                    <option value="recovery">Recovery</option>
                    <option value="race">Race</option>
                    <option value="time_trial">Time Trial</option>
                    <option value="other">Other</option>
                  </NativeSelect>
                </div>
                <div className="space-y-1">
                  <FieldLabel>Distance (km)</FieldLabel>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    placeholder="5.25"
                    value={runDistanceKm}
                    onChange={(e) => setRunDistanceKm(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <FieldLabel>Elapsed time (mm:ss or hh:mm:ss)</FieldLabel>
                <Input
                  required
                  placeholder="28:40"
                  value={runDurationStr}
                  onChange={(e) => setRunDurationStr(e.target.value)}
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={runOptional}
                  onChange={(e) => setRunOptional(e.target.checked)}
                />
                Mark as optional easy run (excluded from mandatory commitment)
              </label>
              <div className="space-y-1">
                <FieldLabel>Notes (optional)</FieldLabel>
                <Textarea
                  value={runNotes}
                  onChange={(e) => setRunNotes(e.target.value)}
                  placeholder="Route, intervals, feel…"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setRunDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={runSaving}>
                  {runSaving ? "Saving…" : "Save run"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
        <Dialog open={sessionDialogOpen} onOpenChange={setSessionDialogOpen}>
          <DialogTrigger asChild>
            <Button size="sm" variant="outline">
              <Plus className="h-3.5 w-3.5" /> Career session
            </Button>
          </DialogTrigger>
          <DialogContent title="Log focused career session">
            <form onSubmit={handleLogCareerSession} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <FieldLabel>Category</FieldLabel>
                  <NativeSelect value={sessCategory} onChange={(e) => setSessCategory(e.target.value)}>
                    {CAREER_CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-1">
                  <FieldLabel>Duration (minutes)</FieldLabel>
                  <Input
                    type="number"
                    min="1"
                    max="1440"
                    required
                    value={sessMinutes}
                    onChange={(e) => setSessMinutes(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <FieldLabel>Topic</FieldLabel>
                <Input
                  required
                  placeholder="e.g. Graphs BFS/DFS, System design caching"
                  value={sessTopic}
                  onChange={(e) => setSessTopic(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <FieldLabel>Notes (optional)</FieldLabel>
                <Textarea value={sessNotes} onChange={(e) => setSessNotes(e.target.value)} />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setSessionDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit">Save session</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
        <Button size="sm" variant="ghost" asChild>
          <Link href="/training">
            <CalendarDays className="h-3.5 w-3.5" /> Weekly schedule
          </Link>
        </Button>
      </div>

      {/* Main Responsive Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left column (main tracking cards) */}
        <div className="space-y-4 lg:col-span-8">
          {/* Career Card (HIGHEST PRIORITY) */}
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-primary" />
                  Career
                  <Badge variant="primary">Highest priority</Badge>
                </CardTitle>
                <CardDescription>
                  {totalCareerSecondsToday > 0
                    ? `${formatHoursMinutes(totalCareerSecondsToday)} focused today (${sessions.length} session${sessions.length === 1 ? "" : "s"})`
                    : "No focused session logged for this date yet"}
                </CardDescription>
              </div>
              <Link
                href="/career"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Open <ArrowRight className="h-3 w-3" />
              </Link>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Persistent Focus Timer */}
              <div className="rounded-lg border border-border bg-muted/40 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                    Focus timer (synced across devices)
                  </span>
                  <span className="font-mono text-base font-semibold tabular-nums">
                    {formatDuration(elapsedDisplay, true)}
                  </span>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <NativeSelect
                    value={timerCategory}
                    onChange={(e) => setTimerCategory(e.target.value)}
                    className="sm:w-36"
                    disabled={timer?.is_running}
                  >
                    {CAREER_CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </NativeSelect>
                  <Input
                    placeholder="What are you working on?"
                    value={timerTopic}
                    onChange={(e) => setTimerTopic(e.target.value)}
                    disabled={timer?.is_running}
                  />
                  <div className="flex gap-1.5 shrink-0">
                    {!timer?.is_running ? (
                      <Button type="button" size="sm" onClick={startOrResumeTimer}>
                        <Play className="h-3.5 w-3.5" />
                        {elapsedDisplay > 0 ? "Resume" : "Start"}
                      </Button>
                    ) : (
                      <Button type="button" size="sm" variant="secondary" onClick={pauseTimer}>
                        <Pause className="h-3.5 w-3.5" /> Pause
                      </Button>
                    )}
                    {elapsedDisplay > 0 && (
                      <Button type="button" size="sm" variant="success" onClick={stopAndSaveTimer}>
                        <Square className="h-3.5 w-3.5" /> Save
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              {/* Add task inline */}
              <form onSubmit={handleAddTask} className="flex flex-col gap-2 sm:flex-row">
                <Input
                  placeholder="Add a task for this date…"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                />
                <div className="flex gap-2">
                  <NativeSelect
                    value={newTaskCategory}
                    onChange={(e) => setNewTaskCategory(e.target.value)}
                    className="sm:w-36"
                  >
                    {CAREER_CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </NativeSelect>
                  <Button type="submit" size="sm" variant="secondary">
                    <Plus className="h-3.5 w-3.5" /> Add
                  </Button>
                </div>
              </form>

              {/* Task list */}
              {tasks.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No tasks scheduled for {selectedDate}.
                </p>
              ) : (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {tasks.map((task) => {
                    const done = task.status === "completed";
                    const overdue = task.due_date && task.due_date < selectedDate && !done;
                    return (
                      <li key={task.id} className="flex items-center justify-between gap-3 px-3 py-2">
                        <button
                          type="button"
                          onClick={() => toggleTaskComplete(task)}
                          className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <span
                            className={cn(
                              "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                              done
                                ? "border-success bg-success text-white"
                                : "border-border bg-card"
                            )}
                          >
                            {done && <Check className="h-3 w-3" />}
                          </span>
                          <span
                            className={cn(
                              "text-sm truncate",
                              done && "line-through text-muted-foreground"
                            )}
                          >
                            {task.title}
                          </span>
                        </button>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {overdue && <Badge variant="warning">Carry-over</Badge>}
                          <Badge variant="outline">{getCategoryLabel(task.category)}</Badge>
                          {!done && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => deferTask(task)}
                            >
                              Defer
                            </Button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Steps & Body Weight row */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Steps Card */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Footprints className="h-4 w-4 text-primary" />
                    Steps
                  </span>
                  <Link
                    href="/training/steps"
                    className="text-xs font-normal text-primary hover:underline"
                  >
                    History
                  </Link>
                </CardTitle>
                <CardDescription>
                  Target: <span className="tabular-nums">{formatNumber(stepTarget)}</span> steps
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-semibold tabular-nums">
                    {resolvedStep ? formatNumber(resolvedStep.steps) : "Not logged"}
                  </span>
                  {stepDiff !== null && (
                    <Badge variant={stepDiff >= 0 ? "success" : "warning"} className="tabular-nums">
                      {formatSignedNumber(stepDiff)}
                    </Badge>
                  )}
                </div>
                <ProgressBar
                  value={resolvedStep ? resolvedStep.steps : 0}
                  max={stepTarget}
                  barClassName={
                    resolvedStep && resolvedStep.steps >= stepTarget
                      ? "bg-success"
                      : "bg-primary"
                  }
                />
                <form onSubmit={saveSteps} className="flex gap-2">
                  <Input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    max="250000"
                    step="1"
                    placeholder="Exact steps"
                    value={stepsInput}
                    onChange={(e) => setStepsInput(e.target.value)}
                    className="tabular-nums"
                  />
                  <Button type="submit" disabled={stepsSaving}>
                    {resolvedStep ? "Update" : "Save"}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Body Weight Card */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Scale className="h-4 w-4 text-primary" />
                    Body weight
                  </span>
                  <Link
                    href="/training/body"
                    className="text-xs font-normal text-primary hover:underline"
                  >
                    Trend
                  </Link>
                </CardTitle>
                <CardDescription>
                  {latestWeight
                    ? `Most recent: ${latestWeight.weight_kg} kg (${latestWeight.date})`
                    : "No weigh-in logged yet"}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-semibold tabular-nums">
                    {bodyRow?.weight_kg != null ? `${bodyRow.weight_kg} kg` : "Not logged"}
                  </span>
                  <Badge variant="outline">Target 70 kg</Badge>
                </div>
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
                  <Button type="submit" disabled={weightSaving}>
                    {bodyRow?.weight_kg != null ? "Update" : "Save"}
                  </Button>
                </form>
                <p className="text-[11px] text-muted-foreground">
                  Previous weigh-ins are never copied into today&apos;s entry.
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Training Plan & Running Row */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Strength Card */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Dumbbell className="h-4 w-4 text-primary" />
                    Strength plan
                  </span>
                  <Link
                    href="/training/strength"
                    className="text-xs font-normal text-primary hover:underline"
                  >
                    Logger
                  </Link>
                </CardTitle>
                <CardDescription>
                  {scheduleException
                    ? `${scheduleException.exception_type} day`
                    : isLiftScheduled
                    ? `Planned: ${scheduleSlot?.lift_label ?? scheduleSlot?.lift_type}`
                    : "No lift scheduled"}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {workouts.length > 0 ? (
                  <div className="space-y-2">
                    {workouts.map((w) => (
                      <Link
                        key={w.id}
                        href={`/training/strength?edit=${w.id}`}
                        className="flex items-center justify-between rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-xs hover:opacity-90"
                      >
                        <span className="font-medium capitalize">
                          {w.title || w.workout_type}
                        </span>
                        <Badge variant="success">Logged</Badge>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">
                      {isLiftScheduled
                        ? "Completion requires a logged workout."
                        : "Rest day — not counted as missed."}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" asChild>
                        <Link href={`/training/strength?date=${selectedDate}&type=${scheduleSlot?.lift_type ?? "push"}&new=1`}>
                          Log workout
                        </Link>
                      </Button>
                      {isLiftScheduled && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => upsertDailyLog({ planned_lift_status: "skipped" })}
                          >
                            Skip
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => upsertDailyLog({ planned_lift_status: "rest" })}
                          >
                            Mark rest
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Running Card */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-primary" />
                    Running
                  </span>
                  <Link
                    href="/training/running"
                    className="text-xs font-normal text-primary hover:underline"
                  >
                    All runs
                  </Link>
                </CardTitle>
                <CardDescription>
                  {scheduleException
                    ? `${scheduleException.exception_type} day`
                    : isRunScheduled
                    ? `Planned: ${scheduleSlot?.run_type}${isRunOptional ? " (optional)" : ""}`
                    : "No run scheduled"}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {runs.length > 0 ? (
                  <div className="space-y-2">
                    {runs.map((r) => (
                      <div
                        key={r.id}
                        className="rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-xs flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-medium capitalize">
                            {r.run_type}
                            {r.is_optional ? " (optional)" : ""}
                          </div>
                          <div className="text-muted-foreground tabular-nums">
                            {formatDistance(r.distance_m, distanceUnit)} ·{" "}
                            {formatDuration(r.elapsed_time_s)} ·{" "}
                            {formatPace(r.distance_m, r.elapsed_time_s, distanceUnit)}
                          </div>
                        </div>
                        <Badge variant="success">Logged</Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {isRunScheduled
                      ? isRunOptional
                        ? "Optional easy run — never counted as missed."
                        : "No actual run logged yet."
                      : "Rest from running today."}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => setRunDialogOpen(true)}>
                    <Plus className="h-3.5 w-3.5" /> Quick log run
                  </Button>
                  {isRunScheduled && !isRunOptional && runs.length === 0 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => upsertDailyLog({ planned_run_status: "skipped" })}
                    >
                      Skip
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Right column: Checklist & Reflection */}
        <div className="space-y-4 lg:col-span-4">
          {/* Configurable Daily Checklist */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>Daily checklist</span>
                <Link href="/settings" className="text-xs font-normal text-primary hover:underline">
                  Customize
                </Link>
              </CardTitle>
              <CardDescription>
                Optional items and rest days never count as missed.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {checklistConfig
                  .filter((c) => c.enabled)
                  .map((item) => {
                    const st = getChecklistItemStatus(item);
                    return (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-xs"
                      >
                        <span className="font-medium">
                          {item.label}
                          {item.optional && (
                            <span className="ml-1 text-[10px] font-normal text-muted-foreground">
                              (opt)
                            </span>
                          )}
                        </span>
                        <Badge variant={st.variant}>{st.label}</Badge>
                      </li>
                    );
                  })}
              </ul>
            </CardContent>
          </Card>

          {/* Daily Reflection & Optional Context */}
          <Card>
            <CardHeader>
              <CardTitle>Notes & check-in</CardTitle>
              <CardDescription>Optional daily reflection and context</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Textarea
                rows={3}
                placeholder="Short reflection, training feel, schedule notes…"
                value={reflection}
                onChange={(e) => setReflection(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowOptionalMetrics((v) => !v)}
                className="text-xs font-medium text-primary hover:underline cursor-pointer"
              >
                {showOptionalMetrics ? "Hide optional metrics" : "Add optional energy / sleep / nutrition"}
              </button>
              {showOptionalMetrics && (
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <div className="space-y-1">
                    <FieldLabel>Energy (1–5)</FieldLabel>
                    <Input type="number" min="1" max="5" value={energy} onChange={(e) => setEnergy(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <FieldLabel>Mood (1–5)</FieldLabel>
                    <Input type="number" min="1" max="5" value={mood} onChange={(e) => setMood(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <FieldLabel>Sleep (hours)</FieldLabel>
                    <Input type="number" step="0.5" min="0" max="24" value={sleepHrs} onChange={(e) => setSleepHrs(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <FieldLabel>Soreness (1–5)</FieldLabel>
                    <Input type="number" min="1" max="5" value={soreness} onChange={(e) => setSoreness(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <FieldLabel>Calories (opt)</FieldLabel>
                    <Input type="number" min="0" value={calories} onChange={(e) => setCalories(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <FieldLabel>Protein g (opt)</FieldLabel>
                    <Input type="number" step="0.5" min="0" value={proteinG} onChange={(e) => setProteinG(e.target.value)} />
                  </div>
                </div>
              )}
              <Button size="sm" className="w-full" onClick={saveReflection}>
                Save notes
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
