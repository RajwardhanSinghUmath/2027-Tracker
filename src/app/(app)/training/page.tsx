import { getAuthenticatedOwner } from "@/lib/supabase/server";
import { getLocalDateString } from "@/lib/dates";
import { TrainingNav } from "@/components/training/training-nav";
import { WeeklyScheduleClient } from "@/components/training/weekly-schedule-client";
import type { ScheduleException, WeeklyScheduleSlot } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function TrainingSchedulePage() {
  const { user, supabase } = await getAuthenticatedOwner();
  if (!user || !supabase) return null;

  const { data: settings } = await supabase
    .from("user_settings")
    .select("timezone")
    .eq("user_id", user.id)
    .maybeSingle();
  const todayStr = getLocalDateString(new Date(), settings?.timezone ?? "Asia/Kolkata");

  const [{ data: slots }, { data: exceptions }] = await Promise.all([
    supabase
      .from("weekly_schedule_slots")
      .select("*")
      .eq("user_id", user.id)
      .order("day_of_week", { ascending: true }),
    supabase
      .from("schedule_exceptions")
      .select("*")
      .eq("user_id", user.id)
      .order("date", { ascending: false })
      .limit(30),
  ]);

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Training</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Configurable PPLPP + 3 priority runs, lifting, endurance, exact steps, and physique metrics.
        </p>
      </div>
      <TrainingNav />
      <WeeklyScheduleClient
        userId={user.id}
        todayStr={todayStr}
        initialSlots={(slots ?? []) as WeeklyScheduleSlot[]}
        initialExceptions={(exceptions ?? []) as ScheduleException[]}
      />
    </div>
  );
}
