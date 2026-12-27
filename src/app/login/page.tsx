"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, ShieldAlert, CheckCircle2, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, FieldLabel } from "@/components/ui/input";

function LoginForm({ isConfigured }: { isConfigured: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const errorParam = searchParams.get("error");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(
    errorParam === "unauthorized"
      ? "This account is not authorized to access this private tracker."
      : errorParam === "auth_failed"
      ? "Authentication failed. Please try signing in again."
      : null
  );
  const [resetSent, setResetSent] = React.useState(false);

  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault();
    if (!isConfigured) return;
    setLoading(true);
    setError(null);
    setResetSent(false);
    try {
      const supabase = createClient();
      const { error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authErr) {
        setError(authErr.message);
        return;
      }
      router.push("/today");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setLoading(false);
    }
  }

  async function handlePasswordReset() {
    if (!isConfigured || !email.trim()) {
      setError("Enter your email address first to send a password reset link.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/callback?next=/settings`,
      });
      if (resetErr) setError(resetErr.message);
      else setResetSent(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground font-bold text-lg tabular-nums">
            27
          </div>
          <h1 className="text-xl font-semibold tracking-tight">2027 Personal Tracker</h1>
          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5" />
            Private single-user workspace · Asia/Kolkata
          </p>
        </div>

        {!isConfigured ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-warning">
                <ShieldAlert className="h-4 w-4" />
                Supabase setup required
              </CardTitle>
              <CardDescription>
                This app requires a hosted or local Supabase project for authentication and persistent PostgreSQL storage. No fake local fallback is enabled.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs text-muted-foreground">
              <ol className="list-decimal list-inside space-y-1.5">
                <li>Create a Supabase project and run the SQL migrations in <code className="text-foreground">supabase/migrations/</code>.</li>
                <li>Disable public sign-ups in Supabase Auth Settings and create your single owner user.</li>
                <li>Copy <code className="text-foreground">.env.example</code> to <code className="text-foreground">.env.local</code> and fill in <code className="text-foreground">NEXT_PUBLIC_SUPABASE_URL</code>, <code className="text-foreground">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, and <code className="text-foreground">OWNER_EMAIL</code>.</li>
                <li>Restart the app (or redeploy on Vercel with those environment variables).</li>
              </ol>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Sign in</CardTitle>
              <CardDescription>
                Use your owner email and password. Public registration is disabled.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSignIn} className="space-y-3.5">
                <div className="space-y-1">
                  <FieldLabel htmlFor="email">Email</FieldLabel>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </div>
                <div className="space-y-1">
                  <FieldLabel htmlFor="password">Password</FieldLabel>
                  <Input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </div>

                {error && (
                  <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
                    {error}
                  </p>
                )}

                {resetSent && (
                  <p className="flex items-center gap-1.5 rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-xs text-success">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    Password reset email sent. Check your inbox.
                  </p>
                )}

                <Button type="submit" className="w-full" size="lg" disabled={loading}>
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  Sign in
                </Button>

                <button
                  type="button"
                  onClick={handlePasswordReset}
                  disabled={loading}
                  className="w-full text-center text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  Forgot password?
                </button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
      process.env.NEXT_PUBLIC_SUPABASE_URL.startsWith("http") &&
      !process.env.NEXT_PUBLIC_SUPABASE_URL.includes("your-project-ref")
  );
  return (
    <React.Suspense fallback={<div className="min-h-screen bg-background" />}>
      <LoginForm isConfigured={configured} />
    </React.Suspense>
  );
}
