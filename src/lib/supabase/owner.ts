// Server-side owner allowlist verification.
// Single-user app: even if public signup were accidentally enabled in Supabase,
// only OWNER_EMAIL (when configured) is allowed to access application routes/APIs.

export function isAuthorizedOwnerEmail(email: string | undefined | null): boolean {
  const configured = process.env.OWNER_EMAIL?.trim().toLowerCase();
  if (!configured) {
    // When OWNER_EMAIL is not explicitly set, rely on Supabase Auth + disabled sign-ups + RLS.
    return Boolean(email);
  }
  if (!email) return false;
  return email.trim().toLowerCase() === configured;
}
