import { getAuthenticatedOwner } from "@/lib/supabase/server";
import { getLocalDateString, getMonthBounds, getWeekBounds } from "@/lib/dates";
import { TrainingNav } from "@/components/training/training-nav";
import { StepsClient } from "@/components/training/steps-client";
import type { StepLogRow } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function StepsPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string; month?: string }>;
}) {
  const { user, supabase } = await getAuthenticatedOwner();
  if (!user || !supabase) return null;

  const sp = await searchParams;
  const { data: settings } = await supabase
    .from("user_settings")
    .select("timezone, daily_step_target")
    .eq("user_id", user.id)
    .maybeSingle();

  const tz = settings?.timezone ?? "Asia/Kolkata";
  const dailyTarget = settings?.daily_step_target ?? 15000;
  const todayStr = getLocalDateString(new Date(), tz);
  const weekRef = sp.week && /^\d{4}-\d{2}-\d{2}$/.test(sp.week) ? sp.week : todayStr;
  const { weekStart, weekEnd } = getWeekBounds(weekRef);

  const monthStr =
    sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : todayStr.slice(0, 7);
  const [mYear, mMonth] = monthStr.split("-").map(Number);
  const monthBounds = getMonthBounds(mYear!, mMonth!);

  const fetchStart = weekStart < monthBounds.startDate ? weekStart : monthBounds.startDate;
  const fetchEnd = weekEnd > monthBounds.endDate ? weekEnd : monthBounds.endDate;

  const { data: logs } = await supabase
    .from("step_logs")
    .select("*")
    .eq("user_id", user.id)
    .gte("date", fetchStart)
    .lte("date", fetchEnd)
    .order("date", { ascending: false });

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Training</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Exact integer daily step tracking · Missing days are never treated as zero.
        </p>
      </div>
      <TrainingNav />
      <StepsClient
        todayStr={todayStr}
        dailyTarget={dailyTarget}
        weekStart={weekStart}
        weekEnd={weekEnd}
        monthStr={monthStr}
        monthStart={monthBounds.startDate}
        monthEnd={monthBounds.endDate}
        initialLogs={(logs ?? []) as StepLogRow[]}
      />
    </div>
  );
}
