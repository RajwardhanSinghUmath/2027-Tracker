import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isAuthorizedOwnerEmail } from "@/lib/supabase/owner";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/today";

  if (code) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      if (!isAuthorizedOwnerEmail(data.user.email)) {
        await supabase.auth.signOut();
        return NextResponse.redirect(`${origin}/login?error=unauthorized`);
      }
      return NextResponse.redirect(`${origin}${next.startsWith("/") ? next : "/today"}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_failed`);
}
