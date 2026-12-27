import { NextResponse } from "next/server";
import { requireOwnerApi } from "@/lib/supabase/api-auth";

export async function POST(request: Request) {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const paths: string[] = Array.isArray(body?.paths)
    ? body.paths.filter((p: unknown): p is string => typeof p === "string")
    : [];

  // Enforce path belongs to authenticated owner's folder prefix
  const prefix = `${auth.user.id}/`;
  const allowedPaths = paths.filter((p) => p.startsWith(prefix));
  if (allowedPaths.length === 0) {
    return NextResponse.json({ urls: {} });
  }

  const urls: Record<string, string> = {};
  for (const path of allowedPaths.slice(0, 50)) {
    const { data } = await auth.supabase.storage
      .from("progress-photos")
      .createSignedUrl(path, 3600);
    if (data?.signedUrl) {
      urls[path] = data.signedUrl;
    }
  }

  return NextResponse.json({ urls });
}
