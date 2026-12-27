import { NextResponse } from "next/server";
import { getAuthenticatedOwner } from "./server";

export async function requireOwnerApi() {
  const ctx = await getAuthenticatedOwner();
  if (!ctx.configured) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: "Supabase not configured" }, { status: 503 }),
    };
  }
  if (ctx.unauthorized) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: "Forbidden: owner account only" }, { status: 403 }),
    };
  }
  if (!ctx.user || !ctx.supabase) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    };
  }
  return { ok: true as const, user: ctx.user, supabase: ctx.supabase };
}
