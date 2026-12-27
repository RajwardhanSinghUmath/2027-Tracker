"use client";

import * as React from "react";
import { Plus, Trash2, Check, ExternalLink, Download } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { CAREER_CATEGORIES, getCategoryLabel, summarizeCareerSessions } from "@/lib/domain/career";
import { formatHoursMinutes } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, NativeSelect, FieldLabel } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { SyncBadge, EmptyState, type SyncState } from "@/components/ui/sync-badge";
import type { CareerGoalRow, CareerSessionRow, CareerTaskRow } from "@/lib/types";

type TabKey = "overview" | "tasks" | "sessions" | "dsa" | "apps";

interface DsaRow {
  id: string;
  date: string;
  platform: string;
  problem_title: string;
  problem_url: string | null;
  difficulty: string | null;
  topic: string | null;
  result: string;
  time_minutes: number | null;
  hints_used: boolean;
  revisit_date: string | null;
}

interface ContestRow {
  id: string;
  date: string;
  platform: string;
  contest_name: string;
  rating_before: number | null;
  rating_after: number | null;
  rank: number | null;
  problems_solved: number | null;
}

interface AppRow {
  id: string;
  company: string;
  role: string;
  job_url: string | null;
  date_applied: string;
  current_stage: string | null;
  status: string;
  notes: string | null;
}

interface AssessmentRow {
  id: string;
  company: string;
  role: string | null;
  date: string;
  stage: string;
  result: string | null;
  score: string | null;
  feedback: string | null;
}

export function CareerClient(props: {
  userId: string;
  todayStr: string;
  goalYear: number;
  weekStart: string;
  weekEnd: string;
  initialGoals: CareerGoalRow[];
  initialTasks: CareerTaskRow[];
  initialSessions: CareerSessionRow[];
  initialDsa: DsaRow[];
  initialContests: ContestRow[];
  initialApplications: AppRow[];
  initialAssessments: AssessmentRow[];
}) {
  const { userId, todayStr, goalYear, weekStart, weekEnd } = props;
  const [tab, setTab] = React.useState<TabKey>("overview");
  const [syncState, setSyncState] = React.useState<SyncState>("idle");
  const [syncMsg, setSyncMsg] = React.useState<string | null>(null);

  const [goals, setGoals] = React.useState<CareerGoalRow[]>(props.initialGoals);
  const [tasks, setTasks] = React.useState<CareerTaskRow[]>(props.initialTasks);
  const [sessions, setSessions] = React.useState<CareerSessionRow[]>(props.initialSessions);
  const [dsaLogs, setDsaLogs] = React.useState<DsaRow[]>(props.initialDsa);
  const [contests, setContests] = React.useState<ContestRow[]>(props.initialContests);
  const [apps, setApps] = React.useState<AppRow[]>(props.initialApplications);
  const [assessments, setAssessments] = React.useState<AssessmentRow[]>(props.initialAssessments);

  // Forms
  const [goalTitle, setGoalTitle] = React.useState("");
  const [goalCat, setGoalCat] = React.useState("dsa");
  const [goalDate, setGoalDate] = React.useState("");
  const [goalAspiration, setGoalAspiration] = React.useState(false);

  const [taskTitle, setTaskTitle] = React.useState("");
  const [taskCat, setTaskCat] = React.useState("dsa");
  const [taskDue, setTaskDue] = React.useState(todayStr);
  const [taskPriority, setTaskPriority] = React.useState<"high" | "medium" | "low">("high");

  const [sessDate, setSessDate] = React.useState(todayStr);
  const [sessCat, setSessCat] = React.useState("dsa");
  const [sessMin, setSessMin] = React.useState("60");
  const [sessTopic, setSessTopic] = React.useState("");
  const [sessOutcome, setSessOutcome] = React.useState("");

  const [dsaPlatform, setDsaPlatform] = React.useState("LeetCode");
  const [dsaTitle, setDsaTitle] = React.useState("");
  const [dsaUrl, setDsaUrl] = React.useState("");
  const [dsaDiff, setDsaDiff] = React.useState("medium");
  const [dsaTopic, setDsaTopic] = React.useState("");
  const [dsaResult, setDsaResult] = React.useState("solved");
  const [dsaHints, setDsaHints] = React.useState(false);
  const [dsaRevisit, setDsaRevisit] = React.useState("");

  const [contestPlatform, setContestPlatform] = React.useState("Codeforces");
  const [contestName, setContestName] = React.useState("");
  const [contestRank, setContestRank] = React.useState("");
  const [contestSolved, setContestSolved] = React.useState("");
  const [contestRatingAfter, setContestRatingAfter] = React.useState("");

  const [appCompany, setAppCompany] = React.useState("");
  const [appRole, setAppRole] = React.useState("");
  const [appUrl, setAppUrl] = React.useState("");
  const [appStatus, setAppStatus] = React.useState("applied");

  const [oaCompany, setOaCompany] = React.useState("");
  const [oaStage, setOaStage] = React.useState("OA");
  const [oaResult, setOaResult] = React.useState("pending");
  const [oaScore, setOaScore] = React.useState("");

  const weekSummary = React.useMemo(
    () => summarizeCareerSessions(sessions, weekStart, weekEnd),
    [sessions, weekStart, weekEnd]
  );

  function setSaved(msg?: string) {
    setSyncState("saved");
    setSyncMsg(msg ?? "Saved");
  }

  async function addGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    setSyncState("syncing");
    const supabase = createClient();
    const { data, error } = await supabase
      .from("career_goals")
      .insert({
        user_id: userId,
        goal_year: goalYear,
        title: goalTitle.trim(),
        category: goalCat,
        target_date: goalDate || null,
        priority: "high",
        status: "in_progress",
        is_aspiration: goalAspiration,
      })
      .select()
      .single();
    if (error) {
      setSyncState("error");
      setSyncMsg(error.message);
      return;
    }
    setGoals((prev) => [data as CareerGoalRow, ...prev]);
    setGoalTitle("");
    setGoalDate("");
    setGoalAspiration(false);
    setSaved("Goal added");
  }

  async function updateGoalStatus(id: string, status: string) {
    const supabase = createClient();
    const { data } = await supabase
      .from("career_goals")
      .update({
        status,
        completed_at: status === "completed" ? new Date().toISOString() : null,
      })
      .eq("id", id)
      .eq("user_id", userId)
      .select()
      .single();
    if (data) setGoals((prev) => prev.map((g) => (g.id === id ? (data as CareerGoalRow) : g)));
  }

  async function deleteRow(table: string, id: string, setter: () => void) {
    if (!window.confirm("Delete this record?")) return;
    const supabase = createClient();
    const { error } = await supabase.from(table).delete().eq("id", id).eq("user_id", userId);
    if (!error) setter();
  }

  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    setSyncState("syncing");
    const supabase = createClient();
    const { data, error } = await supabase
      .from("career_tasks")
      .insert({
        user_id: userId,
        title: taskTitle.trim(),
        category: taskCat,
        due_date: taskDue || null,
        priority: taskPriority,
        status: "not_started",
      })
      .select()
      .single();
    if (error) {
      setSyncState("error");
      setSyncMsg(error.message);
      return;
    }
    setTasks((prev) => [data as CareerTaskRow, ...prev]);
    setTaskTitle("");
    setSaved("Task added");
  }

  async function toggleTask(t: CareerTaskRow) {
    const next = t.status === "completed" ? "not_started" : "completed";
    const supabase = createClient();
    const { data } = await supabase
      .from("career_tasks")
      .update({
        status: next,
        completed_at: next === "completed" ? new Date().toISOString() : null,
      })
      .eq("id", t.id)
      .eq("user_id", userId)
      .select()
      .single();
    if (data) setTasks((prev) => prev.map((x) => (x.id === t.id ? (data as CareerTaskRow) : x)));
  }

  async function addSession(e: React.FormEvent) {
    e.preventDefault();
    const mins = Number(sessMin);
    if (!sessTopic.trim() || !Number.isFinite(mins) || mins < 1) return;
    setSyncState("syncing");
    const supabase = createClient();
    const { data, error } = await supabase
      .from("career_sessions")
      .insert({
        user_id: userId,
        date: sessDate,
        duration_s: Math.round(mins * 60),
        category: sessCat,
        topic: sessTopic.trim(),
        outcome: sessOutcome.trim() || null,
      })
      .select()
      .single();
    if (error) {
      setSyncState("error");
      setSyncMsg(error.message);
      return;
    }
    setSessions((prev) => [data as CareerSessionRow, ...prev]);
    setSessTopic("");
    setSessOutcome("");
    setSaved("Session logged");
  }

  async function addDsa(e: React.FormEvent) {
    e.preventDefault();
    if (!dsaTitle.trim()) return;
    const supabase = createClient();
    const { data, error } = await supabase
      .from("dsa_logs")
      .insert({
        user_id: userId,
        date: todayStr,
        platform: dsaPlatform,
        problem_title: dsaTitle.trim(),
        problem_url: dsaUrl.trim() || null,
        difficulty: dsaDiff,
        topic: dsaTopic.trim() || null,
        result: dsaResult,
        hints_used: dsaHints,
        revisit_date: dsaRevisit || null,
      })
      .select()
      .single();
    if (!error && data) {
      setDsaLogs((prev) => [data as DsaRow, ...prev]);
      setDsaTitle("");
      setDsaUrl("");
      setDsaHints(false);
      setDsaRevisit("");
      setSaved("Problem logged");
    }
  }

  async function addContest(e: React.FormEvent) {
    e.preventDefault();
    if (!contestName.trim()) return;
    const supabase = createClient();
    const { data, error } = await supabase
      .from("contest_logs")
      .insert({
        user_id: userId,
        date: todayStr,
        platform: contestPlatform,
        contest_name: contestName.trim(),
        rank: contestRank ? Number(contestRank) : null,
        problems_solved: contestSolved ? Number(contestSolved) : null,
        rating_after: contestRatingAfter ? Number(contestRatingAfter) : null,
      })
      .select()
      .single();
    if (!error && data) {
      setContests((prev) => [data as ContestRow, ...prev]);
      setContestName("");
      setContestRank("");
      setContestSolved("");
      setContestRatingAfter("");
      setSaved("Contest logged");
    }
  }

  async function addApp(e: React.FormEvent) {
    e.preventDefault();
    if (!appCompany.trim() || !appRole.trim()) return;
    const supabase = createClient();
    const { data, error } = await supabase
      .from("application_logs")
      .insert({
        user_id: userId,
        company: appCompany.trim(),
        role: appRole.trim(),
        job_url: appUrl.trim() || null,
        date_applied: todayStr,
        status: appStatus,
      })
      .select()
      .single();
    if (!error && data) {
      setApps((prev) => [data as AppRow, ...prev]);
      setAppCompany("");
      setAppRole("");
      setAppUrl("");
      setSaved("Application logged");
    }
  }

  async function addAssessment(e: React.FormEvent) {
    e.preventDefault();
    if (!oaCompany.trim()) return;
    const supabase = createClient();
    const { data, error } = await supabase
      .from("assessment_logs")
      .insert({
        user_id: userId,
        company: oaCompany.trim(),
        date: todayStr,
        stage: oaStage,
        result: oaResult,
        score: oaScore.trim() || null,
      })
      .select()
      .single();
    if (!error && data) {
      setAssessments((prev) => [data as AssessmentRow, ...prev]);
      setOaCompany("");
      setOaScore("");
      setSaved("Assessment logged");
    }
  }

  async function addAspirationTemplate() {
    const supabase = createClient();
    const { data } = await supabase
      .from("career_goals")
      .insert([
        {
          user_id: userId,
          goal_year: goalYear,
          title: "Prepare for Google off-campus SDE hiring",
          category: "interview",
          priority: "high",
          status: "not_started",
          is_aspiration: true,
          notes: "Editable aspiration — not a guaranteed outcome.",
        },
        {
          user_id: userId,
          goal_year: goalYear,
          title: "Target 6-month internship starting ~Jan 2028",
          category: "internship",
          priority: "high",
          status: "not_started",
          is_aspiration: true,
          notes: "Editable aspiration — timeline depends on hiring windows.",
        },
      ])
      .select();
    if (data) {
      setGoals((prev) => [...(data as CareerGoalRow[]), ...prev]);
      setSaved("Aspiration templates added");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Career</h1>
            <Badge variant="primary">Highest priority</Badge>
            <SyncBadge state={syncState} message={syncMsg} />
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Define your own goals, tasks, sessions, DSA/contests, applications, and OAs. No forced daily hour quotas.
          </p>
        </div>
        <Button size="sm" variant="outline" asChild>
          <a href="/api/export?format=csv&dataset=career">
            <Download className="h-3.5 w-3.5" /> Export sessions CSV
          </a>
        </Button>
      </div>

      {/* Sub-tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-border pb-2">
        {(
          [
            { k: "overview", label: "Goals & Summary" },
            { k: "tasks", label: `Tasks (${tasks.filter((t) => t.status !== "completed").length})` },
            { k: "sessions", label: `Sessions (${sessions.length})` },
            { k: "dsa", label: `DSA & Contests` },
            { k: "apps", label: `Applications & OAs` },
          ] as { k: TabKey; label: string }[]
        ).map((t) => (
          <button
            key={t.k}
            type="button"
            onClick={() => setTab(t.k)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer",
              tab === t.k
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="space-y-4">
          {/* Weekly summary */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card className="p-4">
              <div className="text-xs text-muted-foreground">Focused time this wk</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums">
                {formatHoursMinutes(weekSummary.totalSeconds)}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {weekSummary.sessionCount} session(s) · {weekStart.slice(5)}–{weekEnd.slice(5)}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-muted-foreground">Active goals</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums">
                {goals.filter((g) => g.status !== "completed" && g.status !== "dropped").length}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {goals.filter((g) => g.status === "completed").length} completed
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-muted-foreground">DSA logged</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums">{dsaLogs.length}</div>
              <div className="text-[11px] text-muted-foreground">
                {dsaLogs.filter((d) => d.result === "solved").length} solved independently
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-muted-foreground">Applications / OAs</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums">
                {apps.length} / {assessments.length}
              </div>
              <div className="text-[11px] text-muted-foreground">Self-logged records</div>
            </Card>
          </div>

          {weekSummary.byCategory.length > 0 && (
            <Card className="p-4">
              <div className="text-xs font-semibold mb-2">This week&apos;s focus breakdown</div>
              <div className="flex flex-wrap gap-2">
                {weekSummary.byCategory.map((c) => (
                  <div key={c.category} className="rounded-lg border border-border px-3 py-1.5 text-xs flex items-center gap-2">
                    <span>{getCategoryLabel(c.category)}</span>
                    <Badge variant="primary" className="tabular-nums">
                      {formatHoursMinutes(c.seconds)}
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Goals / milestones */}
          <Card>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Career goals & milestones</CardTitle>
                <CardDescription>
                  Aspirations are clearly labeled and never treated as guaranteed outcomes.
                </CardDescription>
              </div>
              {goals.length === 0 && (
                <Button size="sm" variant="outline" onClick={addAspirationTemplate}>
                  Add optional 2027/28 aspirations
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={addGoal} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <Input
                  className="sm:col-span-4"
                  placeholder="New goal or milestone title"
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  required
                />
                <NativeSelect className="sm:col-span-2" value={goalCat} onChange={(e) => setGoalCat(e.target.value)}>
                  {CAREER_CATEGORIES.map((c) => (
                    <option key={c.key} value={c.key}>{c.label}</option>
                  ))}
                </NativeSelect>
                <Input type="date" className="sm:col-span-2" value={goalDate} onChange={(e) => setGoalDate(e.target.value)} />
                <label className="sm:col-span-2 flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                  <input type="checkbox" checked={goalAspiration} onChange={(e) => setGoalAspiration(e.target.checked)} />
                  Aspiration
                </label>
                <Button type="submit" className="sm:col-span-2">
                  <Plus className="h-3.5 w-3.5" /> Add
                </Button>
              </form>

              {goals.length === 0 ? (
                <EmptyState
                  title="No career goals created yet"
                  description="Define your own milestones — DSA, projects, core CS, internships, or off-campus hiring prep."
                />
              ) : (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {goals.map((g) => (
                    <li key={g.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-medium">{g.title}</span>
                          <Badge variant="outline">{getCategoryLabel(g.category)}</Badge>
                          {g.is_aspiration && <Badge variant="warning">Aspiration</Badge>}
                          {g.target_date && (
                            <span className="text-[11px] text-muted-foreground tabular-nums">Due {g.target_date}</span>
                          )}
                        </div>
                        {g.notes && <p className="text-xs text-muted-foreground mt-0.5">{g.notes}</p>}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <NativeSelect
                          className="h-8 text-xs w-32"
                          value={g.status}
                          onChange={(e) => updateGoalStatus(g.id, e.target.value)}
                        >
                          <option value="not_started">Not started</option>
                          <option value="in_progress">In progress</option>
                          <option value="blocked">Blocked</option>
                          <option value="completed">Completed</option>
                          <option value="paused">Paused</option>
                          <option value="dropped">Dropped</option>
                        </NativeSelect>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-muted-foreground hover:text-danger"
                          onClick={() => deleteRow("career_goals", g.id, () => setGoals((p) => p.filter((x) => x.id !== g.id)))}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "tasks" && (
        <Card>
          <CardHeader><CardTitle>Tasks</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={addTask} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <Input className="sm:col-span-4" placeholder="Task title" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} required />
              <NativeSelect className="sm:col-span-2" value={taskCat} onChange={(e) => setTaskCat(e.target.value)}>
                {CAREER_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </NativeSelect>
              <NativeSelect className="sm:col-span-2" value={taskPriority} onChange={(e) => setTaskPriority(e.target.value as "high" | "medium" | "low")}>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </NativeSelect>
              <Input type="date" className="sm:col-span-2" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} />
              <Button type="submit" className="sm:col-span-2"><Plus className="h-3.5 w-3.5" /> Add</Button>
            </form>

            {tasks.length === 0 ? (
              <p className="text-xs text-muted-foreground">No tasks yet.</p>
            ) : (
              <ul className="divide-y divide-border rounded-lg border border-border">
                {tasks.map((t) => {
                  const done = t.status === "completed";
                  return (
                    <li key={t.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                      <button type="button" onClick={() => toggleTask(t)} className="flex items-center gap-2 text-left flex-1 min-w-0 cursor-pointer">
                        <span className={cn("h-4 w-4 rounded border flex items-center justify-center shrink-0", done ? "bg-success border-success text-white" : "border-border")}>
                          {done && <Check className="h-3 w-3" />}
                        </span>
                        <span className={cn("truncate text-sm", done && "line-through text-muted-foreground")}>{t.title}</span>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Badge variant="outline">{getCategoryLabel(t.category)}</Badge>
                        {t.due_date && <span className="tabular-nums text-muted-foreground">{t.due_date}</span>}
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-danger" onClick={() => deleteRow("career_tasks", t.id, () => setTasks((p) => p.filter((x) => x.id !== t.id)))}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {tab === "sessions" && (
        <Card>
          <CardHeader>
            <CardTitle>Focused study / practice sessions</CardTitle>
            <CardDescription>Logs feed directly into weekly and monthly career reviews.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={addSession} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <Input type="date" className="sm:col-span-2" value={sessDate} onChange={(e) => setSessDate(e.target.value)} required />
              <NativeSelect className="sm:col-span-2" value={sessCat} onChange={(e) => setSessCat(e.target.value)}>
                {CAREER_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </NativeSelect>
              <Input type="number" min="1" max="1440" className="sm:col-span-1" placeholder="Min" value={sessMin} onChange={(e) => setSessMin(e.target.value)} required />
              <Input className="sm:col-span-3" placeholder="Topic" value={sessTopic} onChange={(e) => setSessTopic(e.target.value)} required />
              <Input className="sm:col-span-2" placeholder="Outcome (opt)" value={sessOutcome} onChange={(e) => setSessOutcome(e.target.value)} />
              <Button type="submit" className="sm:col-span-2"><Plus className="h-3.5 w-3.5" /> Log</Button>
            </form>

            {sessions.length === 0 ? (
              <p className="text-xs text-muted-foreground">No sessions logged yet.</p>
            ) : (
              <ul className="divide-y divide-border rounded-lg border border-border">
                {sessions.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-medium text-sm">{s.topic}</span>
                      <div className="text-muted-foreground tabular-nums">
                        {s.date} · {getCategoryLabel(s.category)} · {formatHoursMinutes(s.duration_s)}
                        {s.outcome ? ` · ${s.outcome}` : ""}
                      </div>
                    </div>
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-danger" onClick={() => deleteRow("career_sessions", s.id, () => setSessions((p) => p.filter((x) => x.id !== s.id)))}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {tab === "dsa" && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>DSA problem log</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={addDsa} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <Input className="sm:col-span-2" placeholder="Platform" value={dsaPlatform} onChange={(e) => setDsaPlatform(e.target.value)} required />
                <Input className="sm:col-span-3" placeholder="Problem title" value={dsaTitle} onChange={(e) => setDsaTitle(e.target.value)} required />
                <Input className="sm:col-span-2" placeholder="Topic (e.g. DP)" value={dsaTopic} onChange={(e) => setDsaTopic(e.target.value)} />
                <NativeSelect className="sm:col-span-1" value={dsaDiff} onChange={(e) => setDsaDiff(e.target.value)}>
                  <option value="easy">Easy</option>
                  <option value="medium">Med</option>
                  <option value="hard">Hard</option>
                </NativeSelect>
                <NativeSelect className="sm:col-span-2" value={dsaResult} onChange={(e) => setDsaResult(e.target.value)}>
                  <option value="solved">Solved</option>
                  <option value="solved_with_hints">With hints</option>
                  <option value="attempted">Attempted</option>
                  <option value="reviewed">Reviewed</option>
                  <option value="unsolved">Unsolved</option>
                </NativeSelect>
                <Button type="submit" className="sm:col-span-2"><Plus className="h-3.5 w-3.5" /> Add</Button>
                <Input className="sm:col-span-6" type="url" placeholder="Problem URL (optional)" value={dsaUrl} onChange={(e) => setDsaUrl(e.target.value)} />
                <div className="sm:col-span-3 flex items-center gap-2">
                  <FieldLabel className="shrink-0">Revisit</FieldLabel>
                  <Input type="date" value={dsaRevisit} onChange={(e) => setDsaRevisit(e.target.value)} />
                </div>
                <label className="sm:col-span-3 flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                  <input type="checkbox" checked={dsaHints} onChange={(e) => setDsaHints(e.target.checked)} />
                  Hints / editorial used
                </label>
              </form>
              {dsaLogs.length > 0 && (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {dsaLogs.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                      <div className="flex items-center gap-2 flex-wrap min-w-0">
                        <span className="font-medium">{d.problem_title}</span>
                        <Badge variant="outline">{d.platform}</Badge>
                        {d.difficulty && <Badge variant="default" className="capitalize">{d.difficulty}</Badge>}
                        <Badge variant={d.result === "solved" ? "success" : "warning"}>{d.result.replace(/_/g, " ")}</Badge>
                        {d.revisit_date && <span className="text-muted-foreground tabular-nums">Revisit {d.revisit_date}</span>}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {d.problem_url && (
                          <a href={d.problem_url} target="_blank" rel="noreferrer" className="p-1 text-muted-foreground hover:text-primary">
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-danger" onClick={() => deleteRow("dsa_logs", d.id, () => setDsaLogs((p) => p.filter((x) => x.id !== d.id)))}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Contest log</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={addContest} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <Input className="sm:col-span-2" value={contestPlatform} onChange={(e) => setContestPlatform(e.target.value)} placeholder="Platform" required />
                <Input className="sm:col-span-4" value={contestName} onChange={(e) => setContestName(e.target.value)} placeholder="Contest name" required />
                <Input className="sm:col-span-2" type="number" value={contestSolved} onChange={(e) => setContestSolved(e.target.value)} placeholder="Solved" />
                <Input className="sm:col-span-2" type="number" value={contestRank} onChange={(e) => setContestRank(e.target.value)} placeholder="Rank" />
                <Button type="submit" className="sm:col-span-2"><Plus className="h-3.5 w-3.5" /> Log</Button>
              </form>
              {contests.length > 0 && (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {contests.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                      <span><strong>{c.contest_name}</strong> · {c.platform} ({c.date}) {c.problems_solved != null ? `· ${c.problems_solved} solved` : ""} {c.rank != null ? `· Rank #${c.rank}` : ""}</span>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-danger" onClick={() => deleteRow("contest_logs", c.id, () => setContests((p) => p.filter((x) => x.id !== c.id)))}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "apps" && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Job / internship applications</CardTitle>
              <CardDescription>Manually logged. Does not scrape or monitor job boards.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={addApp} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <Input className="sm:col-span-3" placeholder="Company" value={appCompany} onChange={(e) => setAppCompany(e.target.value)} required />
                <Input className="sm:col-span-3" placeholder="Role" value={appRole} onChange={(e) => setAppRole(e.target.value)} required />
                <NativeSelect className="sm:col-span-2" value={appStatus} onChange={(e) => setAppStatus(e.target.value)}>
                  <option value="saved">Saved</option>
                  <option value="applied">Applied</option>
                  <option value="oa">OA</option>
                  <option value="interview">Interview</option>
                  <option value="offer">Offer</option>
                  <option value="rejected">Rejected</option>
                  <option value="withdrawn">Withdrawn</option>
                </NativeSelect>
                <Input className="sm:col-span-2" type="url" placeholder="Job URL (opt)" value={appUrl} onChange={(e) => setAppUrl(e.target.value)} />
                <Button type="submit" className="sm:col-span-2"><Plus className="h-3.5 w-3.5" /> Add</Button>
              </form>
              {apps.length > 0 && (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {apps.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold">{a.company}</span>
                        <span>{a.role}</span>
                        <Badge variant={a.status === "offer" ? "success" : a.status === "rejected" ? "danger" : "outline"} className="capitalize">{a.status}</Badge>
                        <span className="text-muted-foreground tabular-nums">{a.date_applied}</span>
                      </div>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-danger" onClick={() => deleteRow("application_logs", a.id, () => setApps((p) => p.filter((x) => x.id !== a.id)))}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>OAs & interviews</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={addAssessment} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <Input className="sm:col-span-3" placeholder="Company" value={oaCompany} onChange={(e) => setOaCompany(e.target.value)} required />
                <Input className="sm:col-span-3" placeholder="Stage (e.g. OA, Phone, Onsite)" value={oaStage} onChange={(e) => setOaStage(e.target.value)} required />
                <NativeSelect className="sm:col-span-2" value={oaResult} onChange={(e) => setOaResult(e.target.value)}>
                  <option value="pending">Pending</option>
                  <option value="passed">Passed</option>
                  <option value="failed">Failed</option>
                  <option value="cancelled">Cancelled</option>
                </NativeSelect>
                <Input className="sm:col-span-2" placeholder="Score (opt)" value={oaScore} onChange={(e) => setOaScore(e.target.value)} />
                <Button type="submit" className="sm:col-span-2"><Plus className="h-3.5 w-3.5" /> Add</Button>
              </form>
              {assessments.length > 0 && (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {assessments.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold">{a.company}</span>
                        <span>{a.stage}</span>
                        {a.score && <span className="text-muted-foreground">Score: {a.score}</span>}
                        <Badge variant={a.result === "passed" ? "success" : a.result === "failed" ? "danger" : "warning"} className="capitalize">{a.result ?? "pending"}</Badge>
                        <span className="text-muted-foreground tabular-nums">{a.date}</span>
                      </div>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-danger" onClick={() => deleteRow("assessment_logs", a.id, () => setAssessments((p) => p.filter((x) => x.id !== a.id)))}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
