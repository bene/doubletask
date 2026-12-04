import {
  addDays,
  computeDuoStreak,
  computeStreak,
  todayIn,
  type DayStat,
  type Overview,
  type PersonOverview,
} from "@doubletask/shared";
import { isOnline } from "./bus.ts";
import { syncDays } from "./sync.ts";
import { dayBoard, dayStats } from "./tasks.ts";
import { toPublicUser, type UserRow } from "./users.ts";

export async function personOverview(user: UserRow, now = Date.now()): Promise<PersonOverview & { stats: DayStat[] }> {
  await syncDays(user, now);
  const today = todayIn(user.timezone, now);
  const stats = await dayStats(user.id);
  return {
    user: toPublicUser(user),
    today: await dayBoard(user, today, now),
    tomorrow: await dayBoard(user, addDays(today, 1), now),
    streak: computeStreak(stats, today),
    online: isOnline(user.id),
    lastSeenAt: user.last_seen_at?.getTime() ?? null,
    stats,
  };
}

export async function buildOverview(me: UserRow, buddy: UserRow | undefined): Promise<Overview> {
  const now = Date.now();
  const { stats: myStats, ...mine } = await personOverview(me, now);
  let theirs: PersonOverview | null = null;
  let duoStreak = 0;
  if (buddy) {
    const { stats: buddyStats, ...rest } = await personOverview(buddy, now);
    theirs = rest;
    duoStreak = computeDuoStreak(myStats, mine.today.date, buddyStats, rest.today.date);
  }
  return { me: mine, buddy: theirs, duoStreak, serverTime: now };
}
