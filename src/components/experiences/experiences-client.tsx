"use client";

import * as React from "react";
import { Plus, Trash2, Compass, Waves } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, NativeSelect, FieldLabel } from "@/components/ui/input";
import { Badge, ProgressBar } from "@/components/ui/badge";
import { SyncBadge, EmptyState, type SyncState } from "@/components/ui/sync-badge";
import type { SwimmingMilestoneRow, SwimmingStatusRow, TripRow } from "@/lib/types";

export function ExperiencesClient({
  userId,
  goalYear,
  todayStr,
  initialTrips,
  initialSwimStatus,
  initialMilestones,
}: {
  userId: string;
  goalYear: number;
  todayStr: string;
  initialTrips: TripRow[];
  initialSwimStatus: SwimmingStatusRow | null;
  initialMilestones: SwimmingMilestoneRow[];
}) {
  const [trips, setTrips] = React.useState<TripRow[]>(initialTrips);
  const [swimStatus, setSwimStatus] = React.useState<SwimmingStatusRow | null>(initialSwimStatus);
  const [milestones, setMilestones] = React.useState<SwimmingMilestoneRow[]>(initialMilestones);
  const [syncState, setSyncState] = React.useState<SyncState>("idle");
  const [syncMsg, setSyncMsg] = React.useState<string | null>(null);

  // New trip form
  const [tTitle, setTTitle] = React.useState("");
  const [tDest, setTDest] = React.useState("");
  const [tStart, setTStart] = React.useState("");
  const [tEnd, setTEnd] = React.useState("");
  const [tParticipants, setTParticipants] = React.useState("");
  const [tEstCost, setTEstCost] = React.useState("");
  const [tStatus, setTStatus] = React.useState<TripRow["status"]>("idea");
  const [tNotes, setTNotes] = React.useState("");

  // New milestone form
  const [mTitle, setMTitle] = React.useState("");

  const completedTrips = trips.filter((t) => t.status === "completed").length;
  const completedMilestones = milestones.filter((m) => m.status === "completed").length;

  async function addTrip(e: React.FormEvent) {
    e.preventDefault();
    if (!tTitle.trim()) return;
    setSyncState("syncing");
    const supabase = createClient();
    const { data, error } = await supabase
      .from("trips")
      .insert({
        user_id: userId,
        goal_year: goalYear,
        title: tTitle.trim(),
        destination: tDest.trim() || null,
        start_date: tStart || null,
        end_date: tEnd || null,
        participants: tParticipants.trim() || null,
        estimated_cost: tEstCost ? Number(tEstCost) : null,
        status: tStatus,
        notes: tNotes.trim() || null,
      })
      .select()
      .single();
    if (error) {
      setSyncState("error");
      setSyncMsg(error.message);
      return;
    }
    setTrips((prev) => [...prev, data as TripRow]);
    setTTitle("");
    setTDest("");
    setTStart("");
    setTEnd("");
    setTParticipants("");
    setTEstCost("");
    setTNotes("");
    setSyncState("saved");
    setSyncMsg("Trip saved");
  }

  async function updateTripStatus(id: string, status: TripRow["status"]) {
    const supabase = createClient();
    const { data } = await supabase
      .from("trips")
      .update({ status })
      .eq("id", id)
      .eq("user_id", userId)
      .select()
      .single();
    if (data) setTrips((prev) => prev.map((t) => (t.id === id ? (data as TripRow) : t)));
  }

  async function deleteTrip(id: string) {
    if (!window.confirm("Delete this trip?")) return;
    const supabase = createClient();
    await supabase.from("trips").delete().eq("id", id).eq("user_id", userId);
    setTrips((prev) => prev.filter((t) => t.id !== id));
  }

  async function updateSwimmingGoalStatus(status: SwimmingStatusRow["status"]) {
    setSyncState("syncing");
    const supabase = createClient();
    const { data, error } = await supabase
      .from("swimming_status")
      .upsert(
        {
          user_id: userId,
          goal_year: goalYear,
          status,
          completed_at: status === "completed" ? new Date().toISOString() : null,
        },
        { onConflict: "user_id,goal_year" }
      )
      .select()
      .single();
    if (!error && data) {
      setSwimStatus(data as SwimmingStatusRow);
      setSyncState("saved");
      setSyncMsg("Swimming status updated");
    }
  }

  async function updateMilestoneStatus(m: SwimmingMilestoneRow, status: SwimmingMilestoneRow["status"]) {
    const supabase = createClient();
    const { data } = await supabase
      .from("swimming_milestones")
      .update({
        status,
        achieved_date: status === "completed" ? m.achieved_date || todayStr : null,
      })
      .eq("id", m.id)
      .eq("user_id", userId)
      .select()
      .single();
    if (data) {
      setMilestones((prev) => prev.map((x) => (x.id === m.id ? (data as SwimmingMilestoneRow) : x)));
    }
  }

  async function addMilestone(e: React.FormEvent) {
    e.preventDefault();
    if (!mTitle.trim()) return;
    const supabase = createClient();
    const { data } = await supabase
      .from("swimming_milestones")
      .insert({
        user_id: userId,
        goal_year: goalYear,
        position: milestones.length + 1,
        title: mTitle.trim(),
        status: "not_started",
      })
      .select()
      .single();
    if (data) {
      setMilestones((prev) => [...prev, data as SwimmingMilestoneRow]);
      setMTitle("");
    }
  }

  async function deleteMilestone(id: string) {
    if (!window.confirm("Remove this swimming milestone?")) return;
    const supabase = createClient();
    await supabase.from("swimming_milestones").delete().eq("id", id).eq("user_id", userId);
    setMilestones((prev) => prev.filter((m) => m.id !== id));
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Experiences ({goalYear})</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Two group trips and optional swimming milestones. Only explicitly completed records count.
          </p>
        </div>
        <SyncBadge state={syncState} message={syncMsg} />
      </div>

      {/* Group Trips */}
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-primary" />
              Group Trips ({completedTrips}/2 completed)
            </CardTitle>
            <CardDescription>
              Only trips marked <strong>Completed</strong> count toward the 2 group trips goal.
            </CardDescription>
          </div>
          <Badge variant={completedTrips >= 2 ? "success" : "outline"} className="tabular-nums">
            {completedTrips}/2
          </Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          <ProgressBar value={completedTrips} max={2} barClassName={completedTrips >= 2 ? "bg-success" : "bg-primary"} />

          <form onSubmit={addTrip} className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 rounded-lg border border-border p-3 bg-muted/20">
            <Input className="sm:col-span-4" placeholder="Trip title" value={tTitle} onChange={(e) => setTTitle(e.target.value)} required />
            <Input className="sm:col-span-3" placeholder="Destination" value={tDest} onChange={(e) => setTDest(e.target.value)} />
            <Input className="sm:col-span-2" type="date" value={tStart} onChange={(e) => setTStart(e.target.value)} />
            <Input className="sm:col-span-2" type="date" value={tEnd} onChange={(e) => setTEnd(e.target.value)} />
            <NativeSelect className="sm:col-span-2" value={tStatus} onChange={(e) => setTStatus(e.target.value as TripRow["status"])}>
              <option value="idea">Idea</option>
              <option value="planned">Planned</option>
              <option value="booked">Booked</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </NativeSelect>
            <Input className="sm:col-span-4" placeholder="Group participants" value={tParticipants} onChange={(e) => setTParticipants(e.target.value)} />
            <Input className="sm:col-span-2" type="number" min="0" placeholder="Est. cost (INR)" value={tEstCost} onChange={(e) => setTEstCost(e.target.value)} />
            <Input className="sm:col-span-3" placeholder="Notes (opt)" value={tNotes} onChange={(e) => setTNotes(e.target.value)} />
            <Button type="submit" className="sm:col-span-2"><Plus className="h-3.5 w-3.5" /> Add trip</Button>
          </form>

          {trips.length === 0 ? (
            <EmptyState
              title="No group trips logged yet"
              description="Add trip ideas, plans, bookings, or completed group trips for 2027."
            />
          ) : (
            <div className="space-y-2">
              {trips.map((t) => (
                <div key={t.id} className="flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between text-xs">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold">{t.title}</span>
                      {t.destination && <Badge variant="outline">{t.destination}</Badge>}
                      {t.start_date && (
                        <span className="text-muted-foreground tabular-nums">
                          {t.start_date}{t.end_date ? ` → ${t.end_date}` : ""}
                        </span>
                      )}
                    </div>
                    <div className="text-muted-foreground mt-0.5">
                      {t.participants ? `Group: ${t.participants}` : ""}
                      {t.estimated_cost ? ` · Est ₹${t.estimated_cost.toLocaleString("en-IN")}` : ""}
                      {t.notes ? ` · ${t.notes}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <NativeSelect className="h-8 text-xs w-32" value={t.status} onChange={(e) => updateTripStatus(t.id, e.target.value as TripRow["status"])}>
                      <option value="idea">Idea</option>
                      <option value="planned">Planned</option>
                      <option value="booked">Booked</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </NativeSelect>
                    <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-danger" onClick={() => deleteTrip(t.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Swimming Milestones */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Waves className="h-4 w-4 text-primary" />
              Learn Swimming ({completedMilestones}/{milestones.length} milestones)
            </CardTitle>
            <CardDescription>
              Subject to practical pool/lesson access. Pause or mark not feasible anytime without penalty.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <FieldLabel>Goal status</FieldLabel>
            <NativeSelect
              className="h-8 text-xs w-36"
              value={swimStatus?.status ?? "active"}
              onChange={(e) => updateSwimmingGoalStatus(e.target.value as SwimmingStatusRow["status"])}
            >
              <option value="active">Active</option>
              <option value="paused">Paused</option>
              <option value="not_feasible">Not feasible</option>
              <option value="completed">Completed (verified)</option>
            </NativeSelect>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <ul className="divide-y divide-border rounded-lg border border-border">
            {milestones.map((m, idx) => (
              <li key={m.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between text-xs">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-muted-foreground tabular-nums">{idx + 1}.</span>
                    <span className="text-sm font-medium">{m.title}</span>
                    {m.achieved_date && <Badge variant="success" className="tabular-nums">{m.achieved_date}</Badge>}
                  </div>
                  {m.description && <p className="text-muted-foreground mt-0.5 ml-5">{m.description}</p>}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <NativeSelect className="h-8 text-xs w-36" value={m.status} onChange={(e) => updateMilestoneStatus(m, e.target.value as SwimmingMilestoneRow["status"])}>
                    <option value="not_started">Not started</option>
                    <option value="in_progress">In progress</option>
                    <option value="completed">Completed</option>
                    <option value="paused">Paused</option>
                    <option value="not_feasible">Not feasible</option>
                  </NativeSelect>
                  <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-danger" onClick={() => deleteMilestone(m.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>

          <form onSubmit={addMilestone} className="flex gap-2">
            <Input placeholder="Add custom swimming milestone…" value={mTitle} onChange={(e) => setMTitle(e.target.value)} />
            <Button type="submit" variant="secondary"><Plus className="h-3.5 w-3.5" /> Add</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
