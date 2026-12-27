// Domain calculations for Career tracking (highest priority life area).

export const CAREER_CATEGORIES = [
  { key: "dsa", label: "DSA" },
  { key: "competitive_programming", label: "Competitive Programming" },
  { key: "core_cs", label: "Core CS" },
  { key: "lld", label: "LLD" },
  { key: "hld", label: "HLD" },
  { key: "project", label: "Project" },
  { key: "internship", label: "Internship" },
  { key: "job_application", label: "Job Application" },
  { key: "oa", label: "Online Assessment" },
  { key: "interview", label: "Interview" },
  { key: "coursework", label: "Coursework" },
  { key: "other", label: "Other" },
] as const;

export type CareerCategory = (typeof CAREER_CATEGORIES)[number]["key"];

export interface CareerSessionRecord {
  date: string;
  duration_s: number;
  category: string;
}

export function summarizeCareerSessions(
  sessions: CareerSessionRecord[],
  startDate: string,
  endDate: string
): {
  totalSeconds: number;
  sessionCount: number;
  byCategory: { category: string; seconds: number; count: number }[];
} {
  const inRange = sessions.filter((s) => s.date >= startDate && s.date <= endDate && s.duration_s > 0);
  let totalSeconds = 0;
  const map = new Map<string, { seconds: number; count: number }>();

  for (const s of inRange) {
    totalSeconds += s.duration_s;
    const prev = map.get(s.category) ?? { seconds: 0, count: 0 };
    map.set(s.category, { seconds: prev.seconds + s.duration_s, count: prev.count + 1 });
  }

  const byCategory = Array.from(map.entries())
    .map(([category, v]) => ({ category, ...v }))
    .sort((a, b) => b.seconds - a.seconds);

  return {
    totalSeconds,
    sessionCount: inRange.length,
    byCategory,
  };
}

export function getCategoryLabel(category: string): string {
  return CAREER_CATEGORIES.find((c) => c.key === category)?.label ?? category;
}
