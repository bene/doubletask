import { lockAtFor, todayIn, type DayBoard, type DayStat, type Repeat, type Task, type TaskStatus } from "@doubletask/shared";
import { all, get } from "./db.ts";
import type { UserRow } from "./users.ts";

export interface TaskRow {
  id: string;
  user_id: string;
  date: string;
  title: string;
  status: TaskStatus;
  position: number;
  late: number;
  series_id: string | null;
  carried_from: string | null;
  carried_to: string | null;
  started_at: number | null;
  completed_at: number | null;
  created_at: number;
  updated_at: number;
  /** Joined from task_series (see TASK_SELECT). */
  series_rule?: string | null;
}

export const toTask = (t: TaskRow): Task => ({
  id: t.id,
  date: t.date,
  title: t.title,
  status: t.status,
  position: t.position,
  late: !!t.late,
  seriesId: t.series_id,
  repeat: t.series_rule ? (JSON.parse(t.series_rule) as Repeat) : null,
  carriedFrom: t.carried_from,
  carriedTo: t.carried_to,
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

/**
 * Renaming or removing a task is allowed while its day can still be planned.
 * Extras never counted, and carried-over tasks landed after the plan locked,
 * so those two can always be changed.
 */
export const canChange = (user: UserRow, t: TaskRow, now = Date.now()) => !!t.late || !!t.carried_from || canPlan(user, t.date, now);

/** Tasks with the rule of the repeating task they come from. */
const TASK_SELECT = "SELECT t.*, s.rule AS series_rule FROM tasks t LEFT JOIN task_series s ON s.id = t.series_id";

export const getTask = (id: string) => get<TaskRow>(`${TASK_SELECT} WHERE t.id = ?`, id);

export const tasksFor = (userId: string, date: string) =>
  all<TaskRow>(`${TASK_SELECT} WHERE t.user_id = ? AND t.date = ? ORDER BY t.position, t.created_at`, userId, date);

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
