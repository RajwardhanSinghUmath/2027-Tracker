import { describe, it, expect } from "vitest";
import { parseHevyCsv, parseStravaActivitiesCsv } from "../src/lib/domain/importers";

describe("Hevy workouts CSV importer", () => {
  it("groups sets into workouts/exercises, excludes warmups from hard sets, and computes duration", () => {
    const csv = [
      "title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe",
      '"Push A","3 Jan 2027, 18:30","3 Jan 2027, 19:35","Great session","Barbell Bench Press","","Pause reps",0,"warmup",40,10,,,',
      '"Push A","3 Jan 2027, 18:30","3 Jan 2027, 19:35","Great session","Barbell Bench Press","","Pause reps",1,"normal",70,6,,,8.5',
      '"Push A","3 Jan 2027, 18:30","3 Jan 2027, 19:35","Great session","Barbell Bench Press","","Pause reps",2,"failure",70,5,,,9.5',
      '"Push A","3 Jan 2027, 18:30","3 Jan 2027, 19:35","Great session","Pull Up","1","",0,"normal",0,10,,,',
      '"Push A","3 Jan 2027, 18:30","3 Jan 2027, 19:35","Great session","Plank","","",0,"normal",0,,0,60,',
    ].join("\n");

    const res = parseHevyCsv(csv, "Asia/Kolkata");
    expect(res.errors).toHaveLength(0);
    expect(res.unitDetected).toBe("kg");
    expect(res.skippedNonRepSets).toBe(1);
    expect(res.workouts).toHaveLength(1);

    const w = res.workouts[0]!;
    expect(w.date).toBe("2027-01-03");
    expect(w.workout_type).toBe("push");
    expect(w.duration_s).toBe(65 * 60);
    expect(w.external_id).toContain("hevy:");
    expect(w.exercises).toHaveLength(2);

    const bench = w.exercises[0]!;
    expect(bench.sets).toHaveLength(3);
    expect(bench.sets[0]?.set_type).toBe("warmup");
    expect(bench.sets[0]?.is_hard_set).toBe(false);
    expect(bench.sets[1]?.set_type).toBe("working");
    expect(bench.sets[1]?.is_hard_set).toBe(true);
    expect(bench.sets[1]?.load_kg).toBe(70);
    expect(bench.sets[1]?.rpe).toBe(8.5);
    expect(bench.sets[2]?.set_type).toBe("failure");

    const pullup = w.exercises[1]!;
    expect(pullup.superset_group).toBe("S1");
    expect(pullup.sets[0]?.is_bodyweight).toBe(true);
  });

  it("converts weight_lbs exports to kg automatically", () => {
    const csv = [
      "title,start_time,end_time,exercise_title,set_type,weight_lbs,reps",
      '"Legs","5 Jan 2027, 07:00","5 Jan 2027, 08:00","Squat","normal",220.46,5',
    ].join("\n");

    const res = parseHevyCsv(csv);
    expect(res.unitDetected).toBe("lbs");
    expect(res.workouts[0]?.exercises[0]?.sets[0]?.load_kg).toBeCloseTo(100, 1);
    expect(res.workouts[0]?.workout_type).toBe("legs");
  });
});

describe("Strava activities.csv importer", () => {
  it("imports only running activities, prefers exact meters column, converts UTC to Asia/Kolkata, and dedups by Activity ID", () => {
    const csv = [
      "Activity ID,Activity Date,Activity Name,Activity Type,Activity Description,Elapsed Time,Distance,Moving Time,Average Heart Rate,Max Heart Rate,Elevation Gain,Distance,Activity Gear,Workout Type",
      '123456,"Jan 10, 2027, 1:00:00 AM","Sunday Long Run","Run","Felt smooth",4500,12.50,4420,148,165,85,12543.4,"Novablast",2',
      '123457,"Jan 10, 2027, 8:00:00 PM","Late night threshold","Run","",1500,5.00,1490,172,182,20,5012.0,"",3',
      '123458,"Jan 11, 2027, 6:00:00 AM","Commute Ride","Ride","",1800,10.0,1750,130,150,40,10000,"",',
    ].join("\n");

    const res = parseStravaActivitiesCsv(csv, "Asia/Kolkata");
    expect(res.errors).toHaveLength(0);
    expect(res.skippedNonRuns).toBe(1);
    expect(res.runs).toHaveLength(2);

    const longRun = res.runs[0]!;
    expect(longRun.external_id).toBe("strava:123456");
    expect(longRun.date).toBe("2027-01-10"); // 01:00 UTC = 06:30 IST
    expect(longRun.distance_m).toBe(12543); // exact meters from 2nd Distance col
    expect(longRun.elapsed_time_s).toBe(4500);
    expect(longRun.moving_time_s).toBe(4420);
    expect(longRun.run_type).toBe("long");
    expect(longRun.avg_hr).toBe(148);
    expect(longRun.shoes).toBe("Novablast");

    const thresholdRun = res.runs[1]!;
    expect(thresholdRun.date).toBe("2027-01-11"); // 20:00 UTC Jan 10 = 01:30 IST Jan 11
    expect(thresholdRun.run_type).toBe("threshold");
    expect(thresholdRun.distance_m).toBe(5012);
  });
});
