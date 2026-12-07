import { addDays, nextOccurrence, occursOn, resolveRepeat, todayIn, type Repeat, type Series } from "@doubletask/shared";
import { all, get, run } from "./db.ts";
import { isId, newId } from "./ids.ts";
import { canPlan, type TaskRow } from "./tasks.ts";
import type { UserRow } from "./users.ts";

/**
 * A repeating task. Its occurrences are ordinary tasks (with `series_id` set),
 * created for today and tomorrow as those days come up, so they get planned,
 * locked and finished like everything else.
 */
export interface SeriesRow {
  id: string;
  user_id: string;
  title: string;
  rule: Repeat;
  /** The date the rule is anchored on. */
  start_date: string;
  /** Every day up to here has been considered, so a removed occurrence doesn't come back. */
  materialized_through: string;
  /** When the rule was last set: an occurrence counts as planned if that was before its day locked. */
  rule_set_at: Date;
  created_at: Date;
}

/** A repeating task by id. Ids that aren't UUIDs find nothing. */
export const getSeries = async (id: string) =>
  isId(id) ? get<SeriesRow>("SELECT * FROM task_series WHERE id = $1", id) : undefined;

export const seriesFor = (userId: string) =>
  all<SeriesRow>("SELECT * FROM task_series WHERE user_id = $1 ORDER BY created_at", userId);

export const toSeries = (s: SeriesRow, today: string): Series => ({
  id: s.id,
  title: s.title,
  repeat: s.rule,
  startDate: s.start_date,
  next: nextOccurrence(s.rule, s.start_date, today),
});

/** Start repeating from `start`. The caller creates or links the task for `start` itself, then calls fillSeries. */
export async function createSeries(user: UserRow, input: { id?: string; title: string; rule: Repeat; start: string }, now: number) {
  const series: SeriesRow = {
    id: input.id ?? newId(),
    user_id: user.id,
    title: input.title,
    // Stored with the anchor's defaults filled in, so tasks can describe it on their own.
    rule: resolveRepeat(input.rule, input.start),
    start_date: input.start,
    materialized_through: input.start,
    rule_set_at: new Date(now),
    created_at: new Date(now),
  };
  await run(
    `INSERT INTO task_series (id, user_id, title, rule, start_date, materialized_through, rule_set_at, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    series.id, series.user_id, series.title, JSON.stringify(series.rule), series.start_date, series.materialized_through,
    series.rule_set_at, series.created_at,
  );
  return series;
}

/** Put an occurrence at the end of `date`'s list, unless the series already has one there. */
async function addOccurrence(user: UserRow, series: SeriesRow, date: string, late: boolean, now: number) {
  const max = await get<{ pos: number | null }>("SELECT MAX(position) AS pos FROM tasks WHERE user_id = $1 AND date = $2", user.id, date);
  await run(
    `INSERT INTO tasks (id, user_id, date, title, status, position, late, series_id, created_at, updated_at)
     VALUES ($1, $2, $3, $4, 'todo', $5, $6, $7, $8, $8) ON CONFLICT DO NOTHING`,
    newId(), user.id, date, series.title, (max?.pos ?? 0) + 1, late, series.id, new Date(now),
  );
}

/**
 * Create the occurrences for today and tomorrow that haven't been considered
 * yet. They count toward the streak when the repeat was set before their day's
 * plan locked, even if nobody opened the app until later.
 */
export async function fillSeries(user: UserRow, series: SeriesRow, now: number) {
  const today = todayIn(user.timezone, now);
  const tomorrow = addDays(today, 1);
  if (series.materialized_through >= tomorrow) return;
  let date = addDays(series.materialized_through, 1);
  if (date < today) date = today;
  for (; date <= tomorrow; date = addDays(date, 1)) {
    if (occursOn(series.rule, series.start_date, date)) {
      await addOccurrence(user, series, date, !canPlan(user, date, series.rule_set_at.getTime()), now);
    }
  }
  series.materialized_through = tomorrow;
  await run("UPDATE task_series SET materialized_through = $1 WHERE id = $2", tomorrow, series.id);
}

/** Forget a repeating task. Its tasks stay where they are, as one-off tasks: the foreign key unlinks them. */
export async function deleteSeries(id: string) {
  await run("DELETE FROM task_series WHERE id = $1", id);
}

/** Untouched occurrences: not started, not carried over. Only these follow edits to the series. */
const untouched = (t: TaskRow) => t.status === "todo" && !t.carried_from;

/**
 * Change how a task repeats, or stop it (`rule` null). Days whose plan was still
 * open when the change was made (`at`, which is earlier than `now` for a change
 * made offline) follow it; locked days stay as they are. `anchor` re-anchors the
 * rule (when it's changed from one of its tasks), and `keepTaskId` is that task,
 * which stays put even if the new rule skips its day.
 */
export async function changeSeries(
  user: UserRow,
  series: SeriesRow,
  rule: Repeat | null,
  opts: { anchor?: string; keepTaskId?: string },
  now: number,
  at = now,
) {
  await fillSeries(user, series, now);
  const today = todayIn(user.timezone, now);
  const start = opts.anchor ?? series.start_date;
  const toAdd: string[] = [];
  for (const date of [today, addDays(today, 1)]) {
    if (!canPlan(user, date, at)) continue;
    const fits = !!rule && occursOn(rule, start, date);
    const occurrence = await get<TaskRow>("SELECT * FROM tasks WHERE series_id = $1 AND date = $2", series.id, date);
    if (occurrence && !fits && occurrence.id !== opts.keepTaskId && untouched(occurrence)) {
      await run("DELETE FROM tasks WHERE id = $1", occurrence.id);
    } else if (!occurrence && fits) {
      toAdd.push(date);
    }
  }
  if (!rule) return deleteSeries(series.id);

  series.rule = resolveRepeat(rule, start);
  series.start_date = start;
  series.rule_set_at = new Date(at);
  await run(
    "UPDATE task_series SET rule = $1, start_date = $2, rule_set_at = $3 WHERE id = $4",
    JSON.stringify(series.rule), start, series.rule_set_at, series.id,
  );
  for (const date of toAdd) await addOccurrence(user, series, date, false, now);
}

/** Rename a repeating task, along with its untouched occurrences whose day could still be planned when it was renamed (`at`). */
export async function renameSeries(user: UserRow, series: SeriesRow, title: string, now: number, at = now) {
  await run("UPDATE task_series SET title = $1 WHERE id = $2", title, series.id);
  const upcoming = await all<TaskRow>("SELECT * FROM tasks WHERE series_id = $1 AND date >= $2", series.id, todayIn(user.timezone, now));
  for (const t of upcoming) {
    if (t.title !== title && untouched(t) && canPlan(user, t.date, at)) {
      await run("UPDATE tasks SET title = $1, updated_at = $2 WHERE id = $3", title, new Date(now), t.id);
    }
  }
}
