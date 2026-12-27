"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Download, Upload, Lock } from "lucide-react";
import {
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
import { createClient } from "@/lib/supabase/client";
import { buildWeightTrend, calculateWeightSummary } from "@/lib/domain/body";
import { getWeekBounds } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea, NativeSelect, FieldLabel } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { SyncBadge, EmptyState, type SyncState } from "@/components/ui/sync-badge";
import type { BodyMeasurementRow } from "@/lib/types";

interface PhotoRow {
  id: string;
  date: string;
  storage_path: string;
  pose: string;
  notes: string | null;
}

export function BodyClient({
  userId,
  todayStr,
  targetKg,
  initialMeasurements,
  initialPhotos,
}: {
  userId: string;
  todayStr: string;
  targetKg: number;
  initialMeasurements: BodyMeasurementRow[];
  initialPhotos: PhotoRow[];
}) {
  const router = useRouter();
  const [measurements, setMeasurements] = React.useState<BodyMeasurementRow[]>(initialMeasurements);
  const [photos, setPhotos] = React.useState<PhotoRow[]>(initialPhotos);
  const [signedUrls, setSignedUrls] = React.useState<Record<string, string>>({});
  const [syncState, setSyncState] = React.useState<SyncState>("idle");
  const [syncMsg, setSyncMsg] = React.useState<string | null>(null);

  // Entry form
  const [date, setDate] = React.useState(todayStr);
  const [weightKg, setWeightKg] = React.useState("");
  const [waistCm, setWaistCm] = React.useState("");
  const [chestCm, setChestCm] = React.useState("");
  const [armFlexedCm, setArmFlexedCm] = React.useState("");
  const [armRelaxedCm, setArmRelaxedCm] = React.useState("");
  const [thighCm, setThighCm] = React.useState("");
  const [calfCm, setCalfCm] = React.useState("");
  const [neckCm, setNeckCm] = React.useState("");
  const [bodyFatPct, setBodyFatPct] = React.useState("");
  const [bodyFatMethod, setBodyFatMethod] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [showMore, setShowMore] = React.useState(false);

  // Photo upload
  const [photoDate, setPhotoDate] = React.useState(todayStr);
  const [photoPose, setPhotoPose] = React.useState("front");
  const [uploadingPhoto, setUploadingPhoto] = React.useState(false);

  const { weekStart, weekEnd } = getWeekBounds(todayStr);
  const summary = React.useMemo(
    () => calculateWeightSummary(measurements, targetKg, weekStart, weekEnd),
    [measurements, targetKg, weekStart, weekEnd]
  );

  // Break lines across gaps > 7 days by inserting null spacer points
  const chartData = React.useMemo(() => {
    const raw = buildWeightTrend(measurements, 7);
    const series: { date: string; weight: number | null; ma7: number | null; ma30: number | null }[] = [];
    for (const p of raw) {
      if (p.hasLongGapBefore) {
        series.push({ date: "gap", weight: null, ma7: null, ma30: null });
      }
      series.push({ date: p.date.slice(5), weight: p.weight_kg, ma7: p.ma7, ma30: p.ma30 });
    }
    return series;
  }, [measurements]);

  const waistData = React.useMemo(
    () =>
      measurements
        .filter((m) => m.waist_cm != null)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((m) => ({ date: m.date.slice(5), waist: m.waist_cm })),
    [measurements]
  );

  // Fetch short-lived signed URLs for private progress photos
  React.useEffect(() => {
    if (photos.length === 0) return;
    fetch("/api/photos/signed-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paths: photos.map((p) => p.storage_path) }),
    })
      .then((r) => r.json())
      .then((j) => {
        if (j?.urls) setSignedUrls(j.urls);
      })
      .catch(() => {});
  }, [photos]);

  async function handleSaveMeasurement(e: React.FormEvent) {
    e.preventDefault();
    const parseOpt = (v: string) => (v.trim() === "" ? null : Number(v));
    const w = parseOpt(weightKg);
    const wst = parseOpt(waistCm);
    if (w === null && wst === null && !chestCm && !armFlexedCm && !thighCm && !bodyFatPct) {
      setSyncState("error");
      setSyncMsg("Enter at least weight or one measurement");
      return;
    }

    setSyncState("syncing");
    const supabase = createClient();
    const { data, error } = await supabase
      .from("body_measurements")
      .upsert(
        {
          user_id: userId,
          date,
          weight_kg: w,
          waist_cm: wst,
          chest_cm: parseOpt(chestCm),
          arm_relaxed_cm: parseOpt(armRelaxedCm),
          arm_flexed_cm: parseOpt(armFlexedCm),
          thigh_cm: parseOpt(thighCm),
          calf_cm: parseOpt(calfCm),
          neck_cm: parseOpt(neckCm),
          body_fat_pct: parseOpt(bodyFatPct),
          body_fat_method: bodyFatMethod.trim() || null,
          notes: notes.trim() || null,
          measured_at: new Date().toISOString(),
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

    const row = data as BodyMeasurementRow;
    setMeasurements((prev) =>
      [row, ...prev.filter((m) => m.date !== date)].sort((a, b) => b.date.localeCompare(a.date))
    );
    setWeightKg("");
    setWaistCm("");
    setChestCm("");
    setArmFlexedCm("");
    setArmRelaxedCm("");
    setThighCm("");
    setCalfCm("");
    setNeckCm("");
    setBodyFatPct("");
    setBodyFatMethod("");
    setNotes("");
    setSyncState("saved");
    setSyncMsg(`Saved ${date}`);
    router.refresh();
  }

  async function deleteMeasurement(id: string) {
    if (!window.confirm("Delete this measurement entry?")) return;
    const supabase = createClient();
    const { error } = await supabase.from("body_measurements").delete().eq("id", id).eq("user_id", userId);
    if (!error) {
      setMeasurements((prev) => prev.filter((m) => m.id !== id));
      router.refresh();
    }
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setSyncState("error");
      setSyncMsg("Use JPEG, PNG, or WebP images only");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setSyncState("error");
      setSyncMsg("Image must be under 10 MB");
      return;
    }

    setUploadingPhoto(true);
    setSyncState("syncing");
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const storagePath = `${userId}/${photoDate}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("progress-photos")
        .upload(storagePath, file, { contentType: file.type, upsert: false });
      if (upErr) {
        setSyncState("error");
        setSyncMsg(upErr.message);
        return;
      }

      const { data: row, error: dbErr } = await supabase
        .from("progress_photos")
        .insert({
          user_id: userId,
          date: photoDate,
          storage_path: storagePath,
          pose: photoPose,
          file_size_bytes: file.size,
          mime_type: file.type,
        })
        .select()
        .single();
      if (dbErr) {
        setSyncState("error");
        setSyncMsg(dbErr.message);
        return;
      }
      setPhotos((prev) => [row as PhotoRow, ...prev]);
      setSyncState("saved");
      setSyncMsg("Private photo uploaded");
    } finally {
      setUploadingPhoto(false);
      e.target.value = "";
    }
  }

  async function deletePhoto(photo: PhotoRow) {
    if (!window.confirm("Permanently delete this private progress photo?")) return;
    const supabase = createClient();
    await supabase.storage.from("progress-photos").remove([photo.storage_path]);
    await supabase.from("progress_photos").delete().eq("id", photo.id).eq("user_id", userId);
    setPhotos((prev) => prev.filter((p) => p.id !== photo.id));
  }

  return (
    <div className="space-y-5">
      {/* KPI summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Latest weight</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">
            {summary.latestWeightKg !== null ? `${summary.latestWeightKg} kg` : "—"}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {summary.latestDate ?? "No weigh-in"}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">To target ({targetKg} kg)</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">
            {summary.distanceToTargetKg !== null
              ? `${summary.distanceToTargetKg > 0 ? "+" : ""}${summary.distanceToTargetKg} kg`
              : "—"}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {summary.changeFromStartKg !== null
              ? `${summary.changeFromStartKg > 0 ? "+" : ""}${summary.changeFromStartKg} kg vs start`
              : "—"}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">This week average</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">
            {summary.currentWeekAvgKg !== null ? `${summary.currentWeekAvgKg} kg` : "—"}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {summary.weekOverWeekChangeKg !== null
              ? `${summary.weekOverWeekChangeKg > 0 ? "+" : ""}${summary.weekOverWeekChangeKg} kg vs last wk`
              : "Insufficient prior wk"}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Observed rate</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">
            {summary.rateKgPerWeek !== null
              ? `${summary.rateKgPerWeek > 0 ? "+" : ""}${summary.rateKgPerWeek}`
              : "—"}
          </div>
          <div className="text-[11px] text-muted-foreground">kg/wk (requires ≥14d span)</div>
        </Card>
      </div>

      {/* Log Entry Card */}
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2">
              Log weight & body measurements
              <SyncBadge state={syncState} message={syncMsg} />
            </CardTitle>
            <CardDescription>
              Missing days are never inferred. Body-fat estimates are optional and labeled as imprecise.
            </CardDescription>
          </div>
          <Button size="sm" variant="outline" asChild>
            <a href="/api/export?format=csv&dataset=body">
              <Download className="h-3.5 w-3.5" /> CSV
            </a>
          </Button>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveMeasurement} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <FieldLabel>Date</FieldLabel>
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <FieldLabel>Weight (kg)</FieldLabel>
                <Input type="number" step="0.05" min="15" max="400" placeholder="74.2" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} />
              </div>
              <div className="space-y-1">
                <FieldLabel>Waist (cm, opt)</FieldLabel>
                <Input type="number" step="0.1" min="25" max="250" placeholder="84.0" value={waistCm} onChange={(e) => setWaistCm(e.target.value)} />
              </div>
              <div className="flex items-end">
                <Button type="submit" className="w-full">
                  <Plus className="h-3.5 w-3.5" /> Save entry
                </Button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowMore((v) => !v)}
              className="text-xs font-medium text-primary hover:underline cursor-pointer"
            >
              {showMore ? "Hide extra measurements" : "Add chest, arms, thigh, calf, neck, body-fat estimate, notes…"}
            </button>

            {showMore && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="space-y-1"><FieldLabel>Chest (cm)</FieldLabel><Input type="number" step="0.1" value={chestCm} onChange={(e) => setChestCm(e.target.value)} /></div>
                <div className="space-y-1"><FieldLabel>Arm flexed (cm)</FieldLabel><Input type="number" step="0.1" value={armFlexedCm} onChange={(e) => setArmFlexedCm(e.target.value)} /></div>
                <div className="space-y-1"><FieldLabel>Arm relaxed (cm)</FieldLabel><Input type="number" step="0.1" value={armRelaxedCm} onChange={(e) => setArmRelaxedCm(e.target.value)} /></div>
                <div className="space-y-1"><FieldLabel>Thigh (cm)</FieldLabel><Input type="number" step="0.1" value={thighCm} onChange={(e) => setThighCm(e.target.value)} /></div>
                <div className="space-y-1"><FieldLabel>Calf (cm)</FieldLabel><Input type="number" step="0.1" value={calfCm} onChange={(e) => setCalfCm(e.target.value)} /></div>
                <div className="space-y-1"><FieldLabel>Neck (cm)</FieldLabel><Input type="number" step="0.1" value={neckCm} onChange={(e) => setNeckCm(e.target.value)} /></div>
                <div className="space-y-1"><FieldLabel>Body fat % (est.)</FieldLabel><Input type="number" step="0.1" value={bodyFatPct} onChange={(e) => setBodyFatPct(e.target.value)} /></div>
                <div className="space-y-1"><FieldLabel>Method / source</FieldLabel><Input placeholder="Calipers / BIA / Navy" value={bodyFatMethod} onChange={(e) => setBodyFatMethod(e.target.value)} /></div>
                <div className="col-span-2 sm:col-span-4 space-y-1"><FieldLabel>Notes (travel, illness, unusual meal…)</FieldLabel><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Weight Trend Chart */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Body weight trend</CardTitle>
            <CardDescription>Daily actual + 7-day & 30-day moving averages (breaks across &gt;7d gaps)</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {chartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                Log weigh-ins to see your weight trend.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "var(--muted-fg)" }} />
                  <YAxis domain={["auto", "auto"]} tick={{ fontSize: 11, fill: "var(--muted-fg)" }} unit=" kg" />
                  <Tooltip
                    contentStyle={{ backgroundColor: "var(--card)", borderColor: "var(--border)", borderRadius: "8px", fontSize: "12px" }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <ReferenceLine y={targetKg} stroke="var(--success)" strokeDasharray="4 4" label={{ value: `${targetKg} kg`, fill: "var(--success)", fontSize: 10, position: "insideTopRight" }} />
                  <Line type="monotone" dataKey="weight" name="Weigh-in" stroke="var(--muted-fg)" dot={{ r: 3 }} strokeWidth={1.5} connectNulls={false} />
                  <Line type="monotone" dataKey="ma7" name="7d avg" stroke="var(--primary)" dot={false} strokeWidth={2} connectNulls={false} />
                  <Line type="monotone" dataKey="ma30" name="30d avg" stroke="var(--success)" dot={false} strokeWidth={2} connectNulls={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Waist trend (cm)</CardTitle>
            <CardDescription>Actual recorded waist measurements only</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {waistData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                Log waist circumference to track trend.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={waistData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "var(--muted-fg)" }} />
                  <YAxis domain={["auto", "auto"]} tick={{ fontSize: 11, fill: "var(--muted-fg)" }} unit=" cm" />
                  <Tooltip
                    contentStyle={{ backgroundColor: "var(--card)", borderColor: "var(--border)", borderRadius: "8px", fontSize: "12px" }}
                  />
                  <Line type="monotone" dataKey="waist" name="Waist (cm)" stroke="var(--primary)" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Private Progress Photos */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-primary" />
              Private progress photos
            </CardTitle>
            <CardDescription>
              Stored in a private Supabase Storage bucket with owner-only RLS and short-lived signed URLs.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Input type="date" className="w-[140px]" value={photoDate} onChange={(e) => setPhotoDate(e.target.value)} />
            <NativeSelect className="w-[100px]" value={photoPose} onChange={(e) => setPhotoPose(e.target.value)}>
              <option value="front">Front</option>
              <option value="side">Side</option>
              <option value="back">Back</option>
              <option value="other">Other</option>
            </NativeSelect>
            <label className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium hover:bg-muted cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              {uploadingPhoto ? "Uploading…" : "Upload"}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={handlePhotoUpload} disabled={uploadingPhoto} />
            </label>
          </div>
        </CardHeader>
        <CardContent>
          {photos.length === 0 ? (
            <EmptyState
              title="No progress photos uploaded"
              description="Photos are completely optional and always remain private to your authenticated account."
            />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {photos.map((p) => (
                <div key={p.id} className="rounded-lg border border-border overflow-hidden bg-muted/30">
                  {signedUrls[p.storage_path] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={signedUrls[p.storage_path]}
                      alt={`Progress photo ${p.date} (${p.pose})`}
                      className="aspect-[3/4] w-full object-cover"
                    />
                  ) : (
                    <div className="aspect-[3/4] w-full flex items-center justify-center text-xs text-muted-foreground">
                      Loading…
                    </div>
                  )}
                  <div className="flex items-center justify-between px-2.5 py-1.5 text-[11px]">
                    <span className="tabular-nums">
                      {p.date} · <span className="capitalize">{p.pose}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => deletePhoto(p)}
                      className="text-muted-foreground hover:text-danger cursor-pointer"
                      aria-label="Delete photo"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Measurement History Table */}
      <Card>
        <CardHeader>
          <CardTitle>History ({measurements.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0 sm:p-5 sm:pt-0">
          {measurements.length === 0 ? (
            <p className="p-4 text-xs text-muted-foreground">No body measurements logged yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="py-2 px-3 font-medium">Date</th>
                    <th className="py-2 px-3 font-medium text-right">Weight</th>
                    <th className="py-2 px-3 font-medium text-right">Waist</th>
                    <th className="py-2 px-3 font-medium text-right">BF% (est)</th>
                    <th className="py-2 px-3 font-medium">Notes</th>
                    <th className="py-2 px-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {measurements.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2 px-3 tabular-nums whitespace-nowrap">{m.date}</td>
                      <td className="py-2 px-3 text-right font-semibold tabular-nums">
                        {m.weight_kg != null ? `${m.weight_kg} kg` : "—"}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {m.waist_cm != null ? `${m.waist_cm} cm` : "—"}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {m.body_fat_pct != null ? (
                          <span title={m.body_fat_method ?? "Estimate"}>
                            {m.body_fat_pct}% <Badge variant="outline">est</Badge>
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="py-2 px-3 text-muted-foreground max-w-[200px] truncate">
                        {m.notes ?? "—"}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-danger"
                          onClick={() => deleteMeasurement(m.id)}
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
