import { NextResponse } from "next/server";
import { requireOwnerApi } from "@/lib/supabase/api-auth";
import { stepLogSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = stepLogSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid step data" },
      { status: 400 }
    );
  }

  const { date, steps, source, notes } = parsed.data;
  const expectedVersion = typeof body?.version === "number" ? body.version : null;

  const { data: existing } = await auth.supabase
    .from("step_logs")
    .select("id, version")
    .eq("user_id", auth.user.id)
    .eq("date", date)
    .eq("source", source)
    .maybeSingle();

  if (existing && expectedVersion !== null && existing.version !== expectedVersion) {
    return NextResponse.json(
      {
        error:
          "This step entry was updated on another device. Refresh to see the latest value before overwriting.",
        conflict: true,
      },
      { status: 409 }
    );
  }

  if (existing) {
    const { data, error } = await auth.supabase
      .from("step_logs")
      .update({
        steps,
        notes: notes ?? null,
        version: existing.version + 1,
      })
      .eq("id", existing.id)
      .eq("user_id", auth.user.id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ data, updated: true });
  }

  const { data, error } = await auth.supabase
    .from("step_logs")
    .insert({
      user_id: auth.user.id,
      date,
      steps,
      source,
      notes: notes ?? null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data, updated: false }, { status: 201 });
}

export async function DELETE(request: Request) {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const { error } = await auth.supabase
    .from("step_logs")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ deleted: true });
}
