import { NextResponse } from "next/server";
import { requireOwnerApi } from "@/lib/supabase/api-auth";
import { parseStepsCsv, parseRunsCsv } from "@/lib/domain/csv";

export async function POST(request: Request) {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const dataset = body?.dataset as "steps" | "runs" | undefined;
  const csvText = typeof body?.csv === "string" ? body.csv : "";
  const mode = (body?.mode as "preview" | "commit" | undefined) ?? "preview";
  const overwriteConflicts = Boolean(body?.overwriteConflicts);
  const fileName = typeof body?.fileName === "string" ? body.fileName.slice(0, 120) : "import.csv";

  if (!dataset || !csvText) {
    return NextResponse.json({ error: "Provide dataset ('steps' or 'runs') and csv text." }, { status: 400 });
  }

  const { supabase, user } = auth;

  if (dataset === "steps") {
    const parsed = parseStepsCsv(csvText);
    const valid = parsed.filter((r) => !r.error);
    const errors = parsed.filter((r) => r.error);

    const dates = valid.map((r) => r.date);
    const { data: existingRows } = dates.length
      ? await supabase
          .from("step_logs")
          .select("id,date,steps,source")
          .eq("user_id", user.id)
          .eq("source", "manual")
          .in("date", dates)
      : { data: [] };

    const existingMap = new Map((existingRows ?? []).map((r) => [r.date, r]));
    const conflicts = valid
      .filter((r) => existingMap.has(r.date))
      .map((r) => ({
        date: r.date,
        existingSteps: existingMap.get(r.date)!.steps,
        incomingSteps: r.steps,
      }));

    if (mode === "preview") {
      return NextResponse.json({
        totalRows: parsed.length,
        validRows: valid.length,
        errorRows: errors,
        conflicts,
        newCount: valid.length - conflicts.length,
      });
    }

    let inserted = 0;
    let updated = 0;
    let skipped = 0;

    for (const r of valid) {
      const existing = existingMap.get(r.date);
      if (existing) {
        if (!overwriteConflicts) {
          skipped++;
          continue;
        }
        await supabase
          .from("step_logs")
          .update({ steps: r.steps, notes: r.notes })
          .eq("id", existing.id)
          .eq("user_id", user.id);
        updated++;
      } else {
        const { error } = await supabase.from("step_logs").insert({
          user_id: user.id,
          date: r.date,
          steps: r.steps,
          source: "manual",
          notes: r.notes,
        });
        if (!error) inserted++;
        else skipped++;
      }
    }

    await supabase.from("import_records").insert({
      user_id: user.id,
      source: "csv_import",
      dataset: "steps",
      file_name: fileName,
      row_count: parsed.length,
      inserted_count: inserted,
      updated_count: updated,
      skipped_count: skipped,
      summary: { errorCount: errors.length, overwriteConflicts },
    });

    return NextResponse.json({ inserted, updated, skipped, errorCount: errors.length });
  }

  if (dataset === "runs") {
    const parsed = parseRunsCsv(csvText);
    const valid = parsed.filter((r) => !r.error);
    const errors = parsed.filter((r) => r.error);

    const extIds = valid.map((r) => r.external_id).filter((x): x is string => Boolean(x));
    const { data: existingExt } = extIds.length
      ? await supabase
          .from("run_logs")
          .select("id,external_id,date,distance_m")
          .eq("user_id", user.id)
          .eq("source", "imported")
          .in("external_id", extIds)
      : { data: [] };

    const existingExtSet = new Set((existingExt ?? []).map((r) => r.external_id));
    const duplicates = valid.filter((r) => r.external_id && existingExtSet.has(r.external_id));

    if (mode === "preview") {
      return NextResponse.json({
        totalRows: parsed.length,
        validRows: valid.length,
        errorRows: errors,
        conflicts: duplicates.map((d) => ({
          date: d.date,
          external_id: d.external_id,
          distance_km: (d.distance_m / 1000).toFixed(2),
        })),
        newCount: valid.length - duplicates.length,
      });
    }

    let inserted = 0;
    let skipped = 0;
    for (const r of valid) {
      if (r.external_id && existingExtSet.has(r.external_id)) {
        skipped++;
        continue;
      }
      const { error } = await supabase.from("run_logs").insert({
        user_id: user.id,
        date: r.date,
        run_type: r.run_type,
        distance_m: r.distance_m,
        elapsed_time_s: r.elapsed_time_s,
        source: "imported",
        external_id: r.external_id,
        notes: r.notes,
      });
      if (!error) inserted++;
      else skipped++;
    }

    await supabase.from("import_records").insert({
      user_id: user.id,
      source: "csv_import",
      dataset: "runs",
      file_name: fileName,
      row_count: parsed.length,
      inserted_count: inserted,
      updated_count: 0,
      skipped_count: skipped,
      summary: { errorCount: errors.length },
    });

    return NextResponse.json({ inserted, updated: 0, skipped, errorCount: errors.length });
  }

  return NextResponse.json({ error: "Unsupported dataset" }, { status: 400 });
}
