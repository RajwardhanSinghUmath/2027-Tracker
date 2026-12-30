"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Download, Save, LogOut, Shield } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, FieldLabel } from "@/components/ui/input";
import { SyncBadge, type SyncState } from "@/components/ui/sync-badge";

export function SettingsSimpleClient({
  userId,
  userEmail,
  initialGoalYear,
  initialTimezone,
}: {
  userId: string;
  userEmail: string;
  initialGoalYear: number;
  initialTimezone: string;
}) {
  const router = useRouter();
  const [goalYear, setGoalYear] = React.useState(String(initialGoalYear));
  const [timezone, setTimezone] = React.useState(initialTimezone);
  const [syncState, setSyncState] = React.useState<SyncState>("idle");
  const [syncMsg, setSyncMsg] = React.useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const yr = Number(goalYear);
    if (!Number.isInteger(yr) || yr < 2020 || yr > 2100) return;
    setSyncState("syncing");
    const supabase = createClient();
    const { error } = await supabase
      .from("user_settings")
      .update({ active_goal_year: yr, timezone: timezone.trim() || "Asia/Kolkata" })
      .eq("user_id", userId);
    if (error) {
      setSyncState("error");
      setSyncMsg(error.message);
      return;
    }
    setSyncState("saved");
    setSyncMsg("Saved");
    router.refresh();
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Settings</h1>
            <SyncBadge state={syncState} message={syncMsg} />
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Signed in as <strong>{userEmail}</strong>
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={handleSignOut}>
          <LogOut className="h-3.5 w-3.5" /> Sign out
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Preferences</CardTitle>
          <CardDescription>Configurable goal year & timezone (default Asia/Kolkata).</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <FieldLabel>Goal year</FieldLabel>
              <Input type="number" min="2020" max="2100" value={goalYear} onChange={(e) => setGoalYear(e.target.value)} />
            </div>
            <div className="space-y-1">
              <FieldLabel>Timezone</FieldLabel>
              <Input value={timezone} onChange={(e) => setTimezone(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" size="sm">
                <Save className="h-3.5 w-3.5" /> Save preferences
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Download className="h-4 w-4 text-primary" />
            Export backup
          </CardTitle>
          <CardDescription>Download your full tracker database as JSON anytime.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" asChild>
            <a href="/api/export?format=json">Download JSON backup</a>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            Privacy
          </CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground">
          Single-user private tracker backed by Supabase PostgreSQL with Row Level Security (RLS) and owner-email restriction. Detailed sets/reps stay in Hevy and detailed runs stay in Strava; this app tracks your weekly checklist, daily study hours, body weight, and PRs.
        </CardContent>
      </Card>
    </div>
  );
}
