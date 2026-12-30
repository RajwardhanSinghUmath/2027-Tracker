import { describe, it, expect } from "vitest";
import { buildDefaultWeekRows, summarizeWeekChecklist, type WeeklySessionItem } from "../src/lib/domain/weekly";

describe("Weekly PPLPP + 3 Priority Runs checklist", () => {
  it("generates 5 PPLPP lifts + 3 priority runs on default Mon–Sun days", () => {
    const rows = buildDefaultWeekRows("user-1", "2027-01-04");
    expect(rows).toHaveLength(8);
    expect(rows.filter((r) => r.kind === "lift")).toHaveLength(5);
    expect(rows.filter((r) => r.kind === "run")).toHaveLength(3);

    expect(rows.find((r) => r.session_key === "push_1")?.scheduled_date).toBe("2027-01-04"); // Mon
    expect(rows.find((r) => r.session_key === "pull_1")?.scheduled_date).toBe("2027-01-05"); // Tue
    expect(rows.find((r) => r.session_key === "legs")?.scheduled_date).toBe("2027-01-06"); // Wed
    expect(rows.find((r) => r.session_key === "push_2")?.scheduled_date).toBe("2027-01-07"); // Thu
    expect(rows.find((r) => r.session_key === "pull_2")?.scheduled_date).toBe("2027-01-08"); // Fri
    expect(rows.find((r) => r.session_key === "threshold")?.scheduled_date).toBe("2027-01-04"); // Mon
    expect(rows.find((r) => r.session_key === "intervals")?.scheduled_date).toBe("2027-01-07"); // Thu
    expect(rows.find((r) => r.session_key === "long")?.scheduled_date).toBe("2027-01-10"); // Sun
  });

  it("summarizes completion accurately even when missed Pull moves from Tue to Wed", () => {
    const items: WeeklySessionItem[] = buildDefaultWeekRows("user-1", "2027-01-04").map((r, i) => ({
      ...r,
      id: `id-${i}`,
      // Reschedule pull_1 from Tue to Wed and mark all lifts done
      scheduled_date: r.session_key === "pull_1" ? "2027-01-06" : r.scheduled_date,
      status: r.kind === "lift" ? "done" : r.session_key === "long" ? "done" : "pending",
      completed_date: null,
      notes: null,
    }));

    const summary = summarizeWeekChecklist(items);
    expect(summary.liftsDone).toBe(5);
    expect(summary.liftsTotal).toBe(5);
    expect(summary.allLiftsDone).toBe(true);
    expect(summary.runsDone).toBe(1);
    expect(summary.runsTotal).toBe(3);
    expect(summary.allRunsDone).toBe(false);
  });
});
