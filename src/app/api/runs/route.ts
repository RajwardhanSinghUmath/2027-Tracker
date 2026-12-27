import { NextResponse } from "next/server";
import { requireOwnerApi } from "@/lib/supabase/api-auth";
import { runLogSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = runLogSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid run data" },
      { status: 400 }
    );
  }

  const payload = {
    ...parsed.data,
    external_url: parsed.data.external_url || null,
    user_id: auth.user.id,
  };

  if (payload.source !== "manual" && payload.external_id) {
    const { data: dup } = await auth.supabase
      .from("run_logs")
      .select("id")
      .eq("user_id", auth.user.id)
      .eq("source", payload.source)
      .eq("external_id", payload.external_id)
      .maybeSingle();
    if (dup) {
      return NextResponse.json(
        { error: "A run with this external ID already exists (duplicate prevented).", duplicate: true },
        { status: 409 }
      );
    }
  }

  const { data, error } = await auth.supabase
    .from("run_logs")
    .insert(payload)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : null;
  if (!id) return NextResponse.json({ error: "Missing run id" }, { status: 400 });

  const parsed = runLogSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid run data" },
      { status: 400 }
    );
  }

  const { data: existing } = await auth.supabase
    .from("run_logs")
    .select("version")
    .eq("id", id)
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (!existing) return NextResponse.json({ error: "Run not found" }, { status: 404 });

  const { data, error } = await auth.supabase
    .from("run_logs")
    .update({
      ...parsed.data,
      external_url: parsed.data.external_url || null,
      version: existing.version + 1,
    })
    .eq("id", id)
    .eq("user_id", auth.user.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}

export async function DELETE(request: Request) {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const { error } = await auth.supabase
    .from("run_logs")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ deleted: true });
}
