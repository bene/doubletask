import {
  addDays,
  computeDuoStreak,
  computeStreak,
  lockAtFor,
  todayIn,
  type DayBoard,
  type DayStat,
  type Overview,
  type PersonOverview,
  type Task,
  type TaskStatus,
} from "@doubletask/shared";
import { isOnline } from "./bus.ts";
import { all, get } from "./db.ts";
import { toPublicUser, type UserRow } from "./users.ts";

export interface TaskRow {
  id: string;
  user_id: string;
  date: string;
  title: string;
  status: TaskStatus;
  position: number;
  late: number;
  started_at: number | null;
  completed_at: number | null;
  created_at: number;
  updated_at: number;
}

export const toTask = (t: TaskRow): Task => ({
  id: t.id,
  date: t.date,
  title: t.title,
  status: t.status,
  position: t.position,
  late: !!t.late,
  startedAt: t.started_at,
  completedAt: t.completed_at,
  createdAt: t.created_at,
});

/**
 * Planned tasks for a day can be added/removed until 10 PM the evening before.
 * People who joined (or got paired) after that deadline get a grace pass for
 * that day, so their first day isn't wasted.
 */
export function canPlan(user: UserRow, date: string, now = Date.now()) {
  const today = todayIn(user.timezone, now);
  if (date < today) return false;
  const lockAt = lockAtFor(date, user.timezone);
  const graceFrom = Math.max(user.created_at, user.paired_at ?? 0);
  return now < lockAt || graceFrom >= lockAt;
}

export const getTask = (id: string) => get<TaskRow>("SELECT * FROM tasks WHERE id = ?", id);

export const tasksFor = (userId: string, date: string) =>
  all<TaskRow>("SELECT * FROM tasks WHERE user_id = ? AND date = ? ORDER BY position, created_at", userId, date);

export async function dayBoard(user: UserRow, date: string, now = Date.now()): Promise<DayBoard> {
  return {
    date,
    tasks: (await tasksFor(user.id, date)).map(toTask),
    lockAt: lockAtFor(date, user.timezone),
    editable: canPlan(user, date, now),
  };
}

export const dayStats = (userId: string) =>
  all<DayStat>(
    `SELECT date,
            SUM(CASE WHEN late = 0 THEN 1 ELSE 0 END) AS planned,
            SUM(CASE WHEN late = 0 AND status = 'done' THEN 1 ELSE 0 END) AS done
     FROM tasks WHERE user_id = ? GROUP BY date ORDER BY date`,
    userId,
  );

export async function personOverview(user: UserRow, now = Date.now()): Promise<PersonOverview & { stats: DayStat[] }> {
  const today = todayIn(user.timezone, now);
  const stats = await dayStats(user.id);
  return {
    user: toPublicUser(user),
    today: await dayBoard(user, today, now),
    tomorrow: await dayBoard(user, addDays(today, 1), now),
    streak: computeStreak(stats, today),
    online: isOnline(user.id),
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
