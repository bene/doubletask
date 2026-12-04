import { addDays, todayIn } from "@doubletask/shared";
import { all, run } from "./db.ts";
import { newId } from "./ids.ts";
import { deleteSeries, fillSeries, ruleOf, seriesFor } from "./series.ts";
import { tasksFor, type TaskRow } from "./tasks.ts";
import type { UserRow } from "./users.ts";

const titleKey = (title: string) => title.trim().toLocaleLowerCase();

/**
 * Unfinished tasks from `since` up to yesterday move on to today. The original
 * stays on its day, unfinished, so that day's stats and streaks don't change;
 * today gets a copy that remembers the day it was first planned for.
 */
async function carryOver(user: UserRow, since: string, today: string, now: number) {
  const open = await all<TaskRow>(
    `SELECT * FROM tasks WHERE user_id = ? AND date >= ? AND date < ? AND status != 'done' AND carried_to IS NULL
     ORDER BY date, position, created_at`,
    user.id, since, today,
  );
  if (!open.length) return;

  const onToday = await tasksFor(user.id, today);
  const titles = new Set(onToday.map((t) => titleKey(t.title)));
  const series = new Set(onToday.map((t) => t.series_id).filter(Boolean));
  // Ahead of today's plan, in the order they had.
  let position = Math.min(1, ...onToday.map((t) => t.position)) - open.length;
  const yesterday = addDays(today, -1);

  for (const t of open) {
    // Claiming the task first means two syncs running at once can't both copy it.
    const claimed = await run(
      "UPDATE tasks SET carried_to = ?, status = 'todo', updated_at = ? WHERE id = ? AND carried_to IS NULL",
      today, now, t.id,
    );
    if (!Number(claimed.changes ?? 0)) continue;
    // Already on today's list: planned again by hand, or the next occurrence of a repeating task.
    if (titles.has(titleKey(t.title)) || (t.series_id && series.has(t.series_id))) continue;
    titles.add(titleKey(t.title));
    if (t.series_id) series.add(t.series_id);

    // Working past midnight: keep the timer running on the copy.
    const keepGoing = t.status === "doing" && t.date === yesterday;
    await run(
      `INSERT OR IGNORE INTO tasks (id, user_id, date, title, status, position, late, series_id, carried_from, started_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      newId(), user.id, today, t.title, keepGoing ? "doing" : "todo", position++, t.late, t.series_id,
      t.carried_from ?? t.date, keepGoing ? t.started_at : null, now, now,
    );
  }
}

/**
 * Bring someone's days up to date, once per local day, on the first request
 * that needs it (theirs or their buddy's):
 * - repeating tasks get their occurrences for today and tomorrow, and ended ones are dropped;
 * - unfinished tasks from earlier days move on to today.
 */
export async function syncDays(user: UserRow, now = Date.now()) {
  const today = todayIn(user.timezone, now);
  if (user.synced_on && user.synced_on >= today) return;

  for (const series of await seriesFor(user.id)) {
    const { until } = ruleOf(series);
    if (until && until < today) await deleteSeries(series.id);
    else await fillSeries(user, series, now);
  }
  // Before the first sync, only yesterday's tasks carry over: older ones are long gone.
  await carryOver(user, user.synced_on ?? addDays(today, -1), today, now);

  await run("UPDATE users SET synced_on = ? WHERE id = ?", today, user.id);
  user.synced_on = today;
}
