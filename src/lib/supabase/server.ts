import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabasePublicEnv, isSupabaseConfigured } from "./env";
import { isAuthorizedOwnerEmail } from "./owner";

export async function createServerSupabaseClient() {
  const { url, anonKey } = getSupabasePublicEnv();
  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Called from a Server Component — middleware handles token refresh cookies.
        }
      },
    },
  });
}

export async function getAuthenticatedOwner() {
  if (!isSupabaseConfigured()) {
    return { configured: false as const, user: null, supabase: null, unauthorized: false };
  }
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { configured: true as const, user: null, supabase, unauthorized: false };
  }

  if (!isAuthorizedOwnerEmail(user.email)) {
    return { configured: true as const, user: null, supabase, unauthorized: true };
  }

  return { configured: true as const, user, supabase, unauthorized: false };
}
