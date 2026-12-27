"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Download, Upload, Shield, Trash2, Save, LogOut, Link2Off, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, NativeSelect, FieldLabel } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { SyncBadge, type SyncState } from "@/components/ui/sync-badge";
import type { ChecklistItemConfig, UserSettings } from "@/lib/types";

interface ImportPreview {
  totalRows: number;
  validRows: number;
  newCount: number;
  errorRows: { rowIndex: number; error?: string }[];
  conflicts: { date: string; existingSteps?: number; incomingSteps?: number; external_id?: string | null; distance_km?: string }[];
}

export function SettingsClient({
  userId,
  userEmail,
  initialSettings,
  initialGoalYears,
  initialSources,
  initialImports,
}: {
  userId: string;
  userEmail: string;
  initialSettings: UserSettings | null;
  initialGoalYears: { id: string; year: number; label: string | null; is_active: boolean }[];
  initialSources: { id: string; provider: string; label: string; is_connected: boolean; config: { note?: string } }[];
  initialImports: { id: string; dataset: string; file_name: string | null; inserted_count: number; updated_count: number; skipped_count: number; created_at: string }[];
}) {
  const router = useRouter();
  const [syncState, setSyncState] = React.useState<SyncState>("idle");
  const [syncMsg, setSyncMsg] = React.useState<string | null>(null);

  const [goalYear, setGoalYear] = React.useState(initialSettings?.active_goal_year ?? 2027);
  const [timezone, setTimezone] = React.useState(initialSettings?.timezone ?? "Asia/Kolkata");
  const [dailyStepTarget, setDailyStepTarget] = React.useState(
    String(initialSettings?.daily_step_target ?? 15000)
  );
  const [distanceUnit, setDistanceUnit] = React.useState<"km" | "mi">(
    initialSettings?.distance_unit ?? "km"
  );
  const [weightUnit, setWeightUnit] = React.useState<"kg" | "lb">(
    initialSettings?.weight_unit ?? "kg"
  );
  const [checklist, setChecklist] = React.useState<ChecklistItemConfig[]>(
    initialSettings?.daily_checklist_config ?? []
  );
  const [newChecklistLabel, setNewChecklistLabel] = React.useState("");
  const [goalYears, setGoalYears] = React.useState(initialGoalYears);
  const [newYearInput, setNewYearInput] = React.useState("2028");

  // CSV Import state
  const [importDataset, setImportDataset] = React.useState<"steps" | "runs">("steps");
  const [csvText, setCsvText] = React.useState("");
  const [csvFileName, setCsvFileName] = React.useState("import.csv");
  const [preview, setPreview] = React.useState<ImportPreview | null>(null);
  const [overwriteConflicts, setOverwriteConflicts] = React.useState(false);

  // Danger reset state
  const [confirmReset, setConfirmReset] = React.useState("");
  const [resetting, setResetting] = React.useState(false);

  async function savePreferences(e: React.FormEvent) {
    e.preventDefault();
    const stepNum = Number(dailyStepTarget);
    if (!Number.isInteger(stepNum) || stepNum < 100 || stepNum > 100000) {
      setSyncState("error");
      setSyncMsg("Step target must be an integer 100–100,000");
      return;
    }
    setSyncState("syncing");
    const supabase = createClient();
    const { error } = await supabase
      .from("user_settings")
      .update({
        active_goal_year: goalYear,
        timezone,
        daily_step_target: stepNum,
        distance_unit: distanceUnit,
        weight_unit: weightUnit,
        daily_checklist_config: checklist,
      })
      .eq("user_id", userId);
    if (error) {
      setSyncState("error");
      setSyncMsg(error.message);
      return;
    }
    setSyncState("saved");
    setSyncMsg("Settings saved");
    router.refresh();
  }

  async function createGoalYear() {
    const y = Number(newYearInput);
    if (!Number.isInteger(y) || y < 2020 || y > 2100) return;
    setSyncState("syncing");
    const supabase = createClient();
    const { error } = await supabase.rpc("seed_user_defaults", { p_year: y });
    if (error) {
      setSyncState("error");
      setSyncMsg(error.message);
      return;
    }
    await supabase.from("user_settings").update({ active_goal_year: y }).eq("user_id", userId);
    setGoalYears((prev) => [{ id: String(y), year: y, label: `${y} Goals`, is_active: true }, ...prev.filter((g) => g.year !== y)]);
    setGoalYear(y);
    setSyncState("saved");
    setSyncMsg(`Goal year ${y} created & activated`);
    router.refresh();
  }

  function addCustomChecklistItem() {
    if (!newChecklistLabel.trim()) return;
    const id = `custom_${Date.now()}`;
    setChecklist((prev) => [
      ...prev,
      { id, label: newChecklistLabel.trim(), enabled: true, optional: true },
    ]);
    setNewChecklistLabel("");
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvFileName(file.name);
    const text = await file.text();
    setCsvText(text);
    setPreview(null);
  }

  async function runImport(mode: "preview" | "commit") {
    if (!csvText.trim()) return;
    setSyncState("syncing");
    const res = await fetch("/api/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dataset: importDataset,
        csv: csvText,
        fileName: csvFileName,
        mode,
        overwriteConflicts,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setSyncState("error");
      setSyncMsg(json.error ?? "Import failed");
      return;
    }
    if (mode === "preview") {
      setPreview(json as ImportPreview);
      setSyncState("idle");
    } else {
      setPreview(null);
      setCsvText("");
      setSyncState("saved");
      setSyncMsg(`Imported: ${json.inserted} added, ${json.updated} updated, ${json.skipped} skipped`);
      router.refresh();
    }
  }

  async function handleResetAllData() {
    if (confirmReset !== "DELETE ALL MY DATA") return;
    setResetting(true);
    setSyncState("syncing");
    try {
      const res = await fetch("/api/account/reset", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: confirmReset }),
      });
      const json = await res.json();
      if (!res.ok) {
        setSyncState("error");
        setSyncMsg(json.error ?? "Failed to reset data");
        return;
      }
      setConfirmReset("");
      setSyncState("saved");
      setSyncMsg("All data deleted and reset to empty 2027 defaults");
      router.refresh();
    } finally {
      setResetting(false);
    }
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Settings & Data</h1>
            <SyncBadge state={syncState} message={syncMsg} />
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Signed in as <strong>{userEmail}</strong> · Single-user private database
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={handleSignOut}>
          <LogOut className="h-3.5 w-3.5" /> Sign out
        </Button>
      </div>

      {/* Preferences & Checklist */}
      <Card>
        <CardHeader>
          <CardTitle>Preferences & targets</CardTitle>
          <CardDescription>Goal year is configurable so the app works beyond 2027.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={savePreferences} className="space-y-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <FieldLabel>Active goal year</FieldLabel>
                <NativeSelect value={goalYear} onChange={(e) => setGoalYear(Number(e.target.value))}>
                  {goalYears.map((y) => (
                    <option key={y.year} value={y.year}>{y.year}</option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <FieldLabel>Timezone</FieldLabel>
                <Input value={timezone} onChange={(e) => setTimezone(e.target.value)} />
              </div>
              <div className="space-y-1">
                <FieldLabel>Daily step target</FieldLabel>
                <Input type="number" min="100" max="100000" value={dailyStepTarget} onChange={(e) => setDailyStepTarget(e.target.value)} />
              </div>
              <div className="space-y-1">
                <FieldLabel>Distance display unit</FieldLabel>
                <NativeSelect value={distanceUnit} onChange={(e) => setDistanceUnit(e.target.value as "km" | "mi")}>
                  <option value="km">Kilometers (km — canonical)</option>
                  <option value="mi">Miles (mi)</option>
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <FieldLabel>Weight display unit</FieldLabel>
                <NativeSelect value={weightUnit} onChange={(e) => setWeightUnit(e.target.value as "kg" | "lb")}>
                  <option value="kg">Kilograms (kg — canonical)</option>
                  <option value="lb">Pounds (lb)</option>
                </NativeSelect>
              </div>
            </div>

            {/* Daily Checklist Customization */}
            <div className="space-y-2 pt-2 border-t border-border">
              <div className="text-xs font-semibold">Daily checklist items</div>
              <ul className="space-y-2">
                {checklist.map((item, idx) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 text-xs rounded-lg border border-border px-3 py-2">
                    <label className="flex items-center gap-2 cursor-pointer flex-1">
                      <input
                        type="checkbox"
                        checked={item.enabled}
                        onChange={(e) =>
                          setChecklist((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, enabled: e.target.checked } : c))
                          )
                        }
                      />
                      <span>{item.label}</span>
                    </label>
                    <label className="flex items-center gap-1.5 text-muted-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={item.optional}
                        onChange={(e) =>
                          setChecklist((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, optional: e.target.checked } : c))
                          )
                        }
                      />
                      Optional
                    </label>
                  </li>
                ))}
              </ul>
              <div className="flex gap-2 pt-1">
                <Input placeholder="Add custom checklist item…" value={newChecklistLabel} onChange={(e) => setNewChecklistLabel(e.target.value)} />
                <Button type="button" size="sm" variant="secondary" onClick={addCustomChecklistItem}>
                  <Plus className="h-3.5 w-3.5" /> Add
                </Button>
              </div>
            </div>

            <Button type="submit">
              <Save className="h-3.5 w-3.5" /> Save preferences
            </Button>
          </form>

          {/* Add new goal year */}
          <div className="mt-5 pt-4 border-t border-border flex items-end gap-2 max-w-sm">
            <div className="space-y-1 flex-1">
              <FieldLabel>Create & activate new goal year</FieldLabel>
              <Input type="number" min="2020" max="2100" value={newYearInput} onChange={(e) => setNewYearInput(e.target.value)} />
            </div>
            <Button type="button" variant="outline" onClick={createGoalYear}>
              Add year
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Export / Backup */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Download className="h-4 w-4 text-primary" />
            Export & backup (you own your data)
          </CardTitle>
          <CardDescription>
            Download everything as JSON or export individual CSV datasets anytime. Progress photo binary files live in your private Supabase Storage bucket (`progress-photos`).
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild>
            <a href="/api/export?format=json">Full JSON backup</a>
          </Button>
          <Button variant="outline" asChild><a href="/api/export?format=csv&dataset=steps">Steps CSV</a></Button>
          <Button variant="outline" asChild><a href="/api/export?format=csv&dataset=runs">Runs CSV</a></Button>
          <Button variant="outline" asChild><a href="/api/export?format=csv&dataset=workouts">Workouts CSV</a></Button>
          <Button variant="outline" asChild><a href="/api/export?format=csv&dataset=body">Body Metrics CSV</a></Button>
          <Button variant="outline" asChild><a href="/api/export?format=csv&dataset=career">Career Sessions CSV</a></Button>
        </CardContent>
      </Card>

      {/* CSV Import with preview & conflict detection */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-primary" />
            Import CSV (preview & duplicate detection)
          </CardTitle>
          <CardDescription>
            Steps CSV requires <code>date,steps</code>. Runs CSV requires <code>date,distance_km,duration</code> (optional <code>run_type,external_id,notes</code>).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2 items-center">
            <NativeSelect className="w-36" value={importDataset} onChange={(e) => { setImportDataset(e.target.value as "steps" | "runs"); setPreview(null); }}>
              <option value="steps">Steps CSV</option>
              <option value="runs">Runs CSV</option>
            </NativeSelect>
            <Input type="file" accept=".csv,text/csv" className="max-w-xs" onChange={handleFileSelect} />
            <Button size="sm" variant="secondary" disabled={!csvText.trim()} onClick={() => runImport("preview")}>
              Preview import
            </Button>
          </div>

          {preview && (
            <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2 text-xs">
              <div>
                <strong>{preview.totalRows}</strong> row(s) parsed ·{" "}
                <strong className="text-success">{preview.newCount} new</strong> ·{" "}
                <strong className="text-warning">{preview.conflicts.length} conflict/duplicate(s)</strong> ·{" "}
                <strong className="text-danger">{preview.errorRows.length} invalid</strong>
              </div>
              {preview.errorRows.length > 0 && (
                <ul className="list-disc list-inside text-danger">
                  {preview.errorRows.slice(0, 5).map((e, i) => (
                    <li key={i}>Row {e.rowIndex}: {e.error}</li>
                  ))}
                </ul>
              )}
              {importDataset === "steps" && preview.conflicts.length > 0 && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={overwriteConflicts} onChange={(e) => setOverwriteConflicts(e.target.checked)} />
                  Overwrite existing manual step records for conflicting dates (unchecked = skip conflicts)
                </label>
              )}
              <Button size="sm" onClick={() => runImport("commit")}>
                Confirm & import
              </Button>
            </div>
          )}

          {initialImports.length > 0 && (
            <div className="pt-2 text-[11px] text-muted-foreground space-y-1">
              <div className="font-semibold text-foreground">Recent imports</div>
              {initialImports.slice(0, 5).map((imp) => (
                <div key={imp.id}>
                  {imp.created_at.slice(0, 10)} · {imp.dataset} ({imp.file_name}) — +{imp.inserted_count} / ~{imp.updated_count} / skipped {imp.skipped_count}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* External Integrations (honest status — no fake toggles!) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Link2Off className="h-4 w-4 text-muted-foreground" />
            Future integrations
          </CardTitle>
          <CardDescription>
            Data model supports deduplicated external imports via source IDs. None of these external APIs are currently connected.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {initialSources.map((src) => (
            <div key={src.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs">
              <div>
                <div className="font-medium">{src.label}</div>
                <div className="text-muted-foreground">{src.config?.note ?? "Not connected"}</div>
              </div>
              <Badge variant="outline">Not connected</Badge>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Privacy & Danger Zone */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            Privacy & data control
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-xs text-muted-foreground">
          <p>
            This tracker is strictly single-user and private. All records live in your Supabase PostgreSQL database protected by Row Level Security (RLS), authentication, and the server-side owner email allowlist. No third-party analytics or ads are loaded. No browser push notification toggles are shown because push delivery is not configured.
          </p>
          <div className="rounded-lg border border-danger/30 bg-danger/5 p-3 space-y-2">
            <div className="font-semibold text-danger">Delete all my tracking data</div>
            <p>
              Permanently deletes all your logs, workouts, runs, steps, body measurements, progress photos, career items, trips, and reviews, and resets to empty 2027 defaults. Type <code>DELETE ALL MY DATA</code> to enable.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={confirmReset}
                onChange={(e) => setConfirmReset(e.target.value)}
                placeholder="Type DELETE ALL MY DATA"
              />
              <Button
                variant="danger"
                disabled={confirmReset !== "DELETE ALL MY DATA" || resetting}
                onClick={handleResetAllData}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {resetting ? "Deleting…" : "Reset all data"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
