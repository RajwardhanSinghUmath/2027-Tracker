"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Info, Trash2, Plus, Save } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { DAY_NAMES } from "@/lib/dates";
import { analyzeWeeklySchedule } from "@/lib/domain/schedule";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, NativeSelect, FieldLabel } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { SyncBadge, type SyncState } from "@/components/ui/sync-badge";
import type { ScheduleException, WeeklyScheduleSlot } from "@/lib/types";

export function WeeklyScheduleClient({
  userId,
  todayStr,
  initialSlots,
  initialExceptions,
}: {
  userId: string;
  todayStr: string;
  initialSlots: WeeklyScheduleSlot[];
  initialExceptions: ScheduleException[];
}) {
  const router = useRouter();
  const [slots, setSlots] = React.useState<WeeklyScheduleSlot[]>(initialSlots);
  const [exceptions, setExceptions] = React.useState<ScheduleException[]>(initialExceptions);
  const [syncState, setSyncState] = React.useState<SyncState>("idle");
  const [syncMsg, setSyncMsg] = React.useState<string | null>(null);

  const [excDate, setExcDate] = React.useState(todayStr);
  const [excType, setExcType] = React.useState<ScheduleException["exception_type"]>("deload");
  const [excNotes, setExcNotes] = React.useState("");

  const analysis = React.useMemo(() => analyzeWeeklySchedule(slots), [slots]);

  function updateSlot(dow: number, patch: Partial<WeeklyScheduleSlot>) {
    setSlots((prev) =>
      prev.map((s) => (s.day_of_week === dow ? { ...s, ...patch } : s))
    );
  }

  async function saveSchedule() {
    setSyncState("syncing");
    setSyncMsg(null);
    const supabase = createClient();
    const payload = slots.map((s) => ({
      user_id: userId,
      day_of_week: s.day_of_week,
      is_rest_day: s.is_rest_day,
      lift_type: s.is_rest_day ? null : s.lift_type,
      lift_label: s.is_rest_day ? null : s.lift_label,
      run_type: s.run_type,
      run_is_optional: s.run_is_optional,
      planned_run_distance_m: s.planned_run_distance_m,
      notes: s.notes,
    }));

    const { error } = await supabase
      .from("weekly_schedule_slots")
      .upsert(payload, { onConflict: "user_id,day_of_week" });

    if (error) {
      setSyncState("error");
      setSyncMsg(error.message);
      return;
    }
    setSyncState("saved");
    setSyncMsg("Schedule saved");
    router.refresh();
  }

  async function addException(e: React.FormEvent) {
    e.preventDefault();
    setSyncState("syncing");
    const supabase = createClient();
    const { data, error } = await supabase
      .from("schedule_exceptions")
      .upsert(
        {
          user_id: userId,
          date: excDate,
          exception_type: excType,
          notes: excNotes.trim() || null,
        },
        { onConflict: "user_id,date" }
      )
      .select()
      .single();

    if (error) {
      setSyncState("error");
      setSyncMsg(error.message);
      return;
    }
    setExceptions((prev) => [
      data as ScheduleException,
      ...prev.filter((x) => x.date !== excDate),
    ]);
    setExcNotes("");
    setSyncState("saved");
    setSyncMsg("Exception added");
  }

  async function deleteException(id: string) {
    const supabase = createClient();
    const { error } = await supabase
      .from("schedule_exceptions")
      .delete()
      .eq("id", id)
      .eq("user_id", userId);
    if (!error) {
      setExceptions((prev) => prev.filter((x) => x.id !== id));
    }
  }

  return (
    <div className="space-y-5">
      {/* Summary metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Lifting days / wk</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">{analysis.liftingDays}</div>
          <div className="text-[11px] text-muted-foreground">Target: 5 (PPLPP)</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Priority runs / wk</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">{analysis.mandatoryRuns}</div>
          <div className="text-[11px] text-muted-foreground">Target: 3</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Optional easy runs</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">{analysis.optionalRuns}</div>
          <div className="text-[11px] text-muted-foreground">Excluded from compliance</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Rest / recovery days</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">{analysis.restDays}</div>
          <div className="text-[11px] text-muted-foreground">Mon–Sun week</div>
        </Card>
      </div>

      {/* Density / conflict notices (never auto-moves user schedule) */}
      {analysis.warnings.length > 0 && (
        <div className="space-y-2">
          {analysis.warnings.map((w, i) => (
            <div
              key={i}
              className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                w.severity === "warning"
                  ? "border-warning/30 bg-warning/10 text-warning"
                  : "border-border bg-muted/50 text-muted-foreground"
              }`}
            >
              {w.severity === "warning" ? (
                <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              ) : (
                <Info className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              )}
              <span>{w.message}</span>
            </div>
          ))}
        </div>
      )}

      {/* Editable Mon–Sun grid */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <div>
            <CardTitle>Weekly training schedule (Mon–Sun)</CardTitle>
            <CardDescription>
              Edit any day. Planned distances are targets only and never count toward actual mileage.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <SyncBadge state={syncState} message={syncMsg} />
            <Button size="sm" onClick={saveSchedule}>
              <Save className="h-3.5 w-3.5" /> Save
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {slots.map((slot) => (
              <div
                key={slot.day_of_week}
                className="grid grid-cols-1 gap-3 rounded-lg border border-border p-3 md:grid-cols-12 md:items-center"
              >
                <div className="md:col-span-2 flex items-center justify-between md:block">
                  <span className="text-sm font-semibold">{DAY_NAMES[slot.day_of_week]}</span>
                  <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground mt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={slot.is_rest_day}
                      onChange={(e) => updateSlot(slot.day_of_week, { is_rest_day: e.target.checked })}
                    />
                    No lift / rest
                  </label>
                </div>

                <div className="md:col-span-3 space-y-1">
                  <FieldLabel>Lift</FieldLabel>
                  <NativeSelect
                    disabled={slot.is_rest_day}
                    value={slot.lift_type ?? ""}
                    onChange={(e) => {
                      const val = (e.target.value || null) as WeeklyScheduleSlot["lift_type"];
                      updateSlot(slot.day_of_week, {
                        lift_type: val,
                        lift_label: val ? val.charAt(0).toUpperCase() + val.slice(1).replace("_", " ") : null,
                      });
                    }}
                  >
                    <option value="">None</option>
                    <option value="push">Push</option>
                    <option value="pull">Pull</option>
                    <option value="legs">Legs</option>
                    <option value="upper">Upper</option>
                    <option value="lower">Lower</option>
                    <option value="full_body">Full Body</option>
                    <option value="custom">Custom</option>
                  </NativeSelect>
                </div>

                <div className="md:col-span-3 space-y-1">
                  <FieldLabel>Run</FieldLabel>
                  <NativeSelect
                    value={slot.run_type ?? ""}
                    onChange={(e) => {
                      const val = (e.target.value || null) as WeeklyScheduleSlot["run_type"];
                      updateSlot(slot.day_of_week, {
                        run_type: val,
                        run_is_optional: val === "easy" ? true : slot.run_is_optional,
                      });
                    }}
                  >
                    <option value="">None</option>
                    <option value="threshold">Threshold</option>
                    <option value="intervals">Intervals</option>
                    <option value="long">Long Run</option>
                    <option value="easy">Easy</option>
                    <option value="tempo">Tempo</option>
                    <option value="recovery">Recovery</option>
                    <option value="other">Other</option>
                  </NativeSelect>
                </div>

                <div className="md:col-span-2 space-y-1">
                  <FieldLabel>Planned km (opt)</FieldLabel>
                  <Input
                    type="number"
                    step="0.5"
                    min="0"
                    placeholder="—"
                    disabled={!slot.run_type}
                    value={slot.planned_run_distance_m ? slot.planned_run_distance_m / 1000 : ""}
                    onChange={(e) => {
                      const v = e.target.value.trim();
                      updateSlot(slot.day_of_week, {
                        planned_run_distance_m: v && Number(v) > 0 ? Math.round(Number(v) * 1000) : null,
                      });
                    }}
                  />
                </div>

                <div className="md:col-span-2 flex flex-col justify-center">
                  <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!slot.run_type}
                      checked={slot.run_is_optional}
                      onChange={(e) => updateSlot(slot.day_of_week, { run_is_optional: e.target.checked })}
                    />
                    Optional run
                  </label>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Schedule exceptions: deload / rest / travel / illness / injury */}
      <Card>
        <CardHeader>
          <CardTitle>Schedule exceptions</CardTitle>
          <CardDescription>
            Mark deload days, travel, rest, illness, or injury so they are not counted as missed commitments.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={addException} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <Input
              type="date"
              className="sm:col-span-3"
              value={excDate}
              onChange={(e) => setExcDate(e.target.value)}
              required
            />
            <NativeSelect
              className="sm:col-span-3"
              value={excType}
              onChange={(e) => setExcType(e.target.value as ScheduleException["exception_type"])}
            >
              <option value="deload">Deload</option>
              <option value="rest">Rest day</option>
              <option value="travel">Travel</option>
              <option value="illness">Illness</option>
              <option value="injury">Injury</option>
              <option value="other">Other</option>
            </NativeSelect>
            <Input
              className="sm:col-span-4"
              placeholder="Optional note"
              value={excNotes}
              onChange={(e) => setExcNotes(e.target.value)}
            />
            <Button type="submit" className="sm:col-span-2">
              <Plus className="h-3.5 w-3.5" /> Add
            </Button>
          </form>

          {exceptions.length === 0 ? (
            <p className="text-xs text-muted-foreground">No schedule exceptions logged.</p>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {exceptions.map((ex) => (
                <li key={ex.id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-medium tabular-nums">{ex.date}</span>
                    <Badge variant="warning" className="capitalize">
                      {ex.exception_type}
                    </Badge>
                    {ex.notes && <span className="text-muted-foreground truncate">{ex.notes}</span>}
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground hover:text-danger"
                    onClick={() => deleteException(ex.id)}
                    aria-label={`Delete exception on ${ex.date}`}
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
