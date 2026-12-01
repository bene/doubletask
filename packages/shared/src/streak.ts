import { addDays } from "./dates.ts";
import type { DayStat, StreakInfo } from "./types.ts";

export const isPerfect = (d: DayStat | undefined) => !!d && d.planned > 0 && d.done >= d.planned;

/**
 * A day counts toward the streak when at least one task was planned and every
 * planned task got done. Today only extends the streak once it's complete —
 * until then the streak is "at risk" but not broken.
 */
export function computeStreak(days: DayStat[], today: string): StreakInfo {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const todayComplete = isPerfect(byDate.get(today));

  let current = 0;
  let cursor = todayComplete ? today : addDays(today, -1);
  while (isPerfect(byDate.get(cursor))) {
    current++;
    cursor = addDays(cursor, -1);
  }

  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    if (d.date > today) break;
    if (isPerfect(d)) {
      run = prev && addDays(prev, 1) === d.date ? run + 1 : 1;
      prev = d.date;
      longest = Math.max(longest, run);
    } else {
      run = 0;
      prev = null;
    }
  }

  return { current, longest: Math.max(longest, current), todayComplete, atRisk: !todayComplete && current > 0 };
}

/** Consecutive days on which both buddies had a perfect day. */
export function computeDuoStreak(a: DayStat[], todayA: string, b: DayStat[], todayB: string): number {
  const mapA = new Map(a.map((d) => [d.date, d]));
  const mapB = new Map(b.map((d) => [d.date, d]));
  const both = (date: string) => isPerfect(mapA.get(date)) && isPerfect(mapB.get(date));

  const earliestToday = todayA < todayB ? todayA : todayB;
  let cursor = todayA > todayB ? todayA : todayB;
  // Days that are still in progress for someone don't break the duo streak.
  while (cursor >= earliestToday && !both(cursor)) cursor = addDays(cursor, -1);

  let count = 0;
  while (both(cursor)) {
    count++;
    cursor = addDays(cursor, -1);
  }
  return count;
}
