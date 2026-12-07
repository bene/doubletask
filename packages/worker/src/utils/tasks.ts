import { LIMITS, lockAtFor, todayIn, type DayBoard, type DayStat, type Repeat, type Task, type TaskStatus } from "@doubletask/shared";
import type { H3Event } from "nitro/h3";
import { all, get } from "./db.ts";
import { isId } from "./ids.ts";
import type { UserRow } from "./users.ts";

export interface TaskRow {
  id: string;
  user_id: string;
  date: string;
  title: string;
  status: TaskStatus;
  position: number;
  late: boolean;
  series_id: string | null;
  carried_from: string | null;
  carried_to: string | null;
  started_at: Date | null;
  completed_at: Date | null;
  created_at: Date;
  updated_at: Date;
  /** Joined from task_series (see TASK_SELECT). */
  series_rule?: Repeat | null;
}

export const toTask = (t: TaskRow): Task => ({
  id: t.id,
  date: t.date,
  title: t.title,
  status: t.status,
  position: t.position,
  late: t.late,
  seriesId: t.series_id,
  repeat: t.series_rule ?? null,
  carriedFrom: t.carried_from,
  carriedTo: t.carried_to,
  startedAt: t.started_at?.getTime() ?? null,
  completedAt: t.completed_at?.getTime() ?? null,
  createdAt: t.created_at.getTime(),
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
  const graceFrom = Math.max(user.created_at.getTime(), user.paired_at?.getTime() ?? 0);
  return now < lockAt || graceFrom >= lockAt;
}

/**
 * Renaming or removing a task is allowed while its day can still be planned.
 * Extras never counted, and carried-over tasks landed after the plan locked,
 * so those two can always be changed.
 */
export const canChange = (user: UserRow, t: TaskRow, now = Date.now()) => t.late || !!t.carried_from || canPlan(user, t.date, now);

/**
 * When a change to tasks was made, as the client says in `X-DoubleTask-Made-At` (epoch ms). Changes made offline
 * reach the server later, and are judged by the day and the plan deadline as they were when they were made: a task
 * finished at 11 PM counts for that day even if it syncs the next morning. Never later than now; a change older
 * than `LIMITS.offlineDays` counts as made now.
 */
export function madeAt(event: H3Event, now: number) {
  const at = Number(event.req.headers.get("x-doubletask-made-at"));
  return Number.isFinite(at) && at >= now - LIMITS.offlineDays * 86_400_000 ? Math.min(at, now) : now;
}

/** Tasks with the rule of the repeating task they come from. */
const TASK_SELECT = "SELECT t.*, s.rule AS series_rule FROM tasks t LEFT JOIN task_series s ON s.id = t.series_id";

/** A task by id. Ids that aren't UUIDs (from a URL, say) find nothing. */
export const getTask = async (id: string) => (isId(id) ? get<TaskRow>(`${TASK_SELECT} WHERE t.id = $1`, id) : undefined);

export const tasksFor = (userId: string, date: string) =>
  all<TaskRow>(`${TASK_SELECT} WHERE t.user_id = $1 AND t.date = $2 ORDER BY t.position, t.created_at`, userId, date);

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
            COUNT(*) FILTER (WHERE NOT late) AS planned,
            COUNT(*) FILTER (WHERE NOT late AND status = 'done') AS done
     FROM tasks WHERE user_id = $1 GROUP BY date ORDER BY date`,
    userId,
  );
