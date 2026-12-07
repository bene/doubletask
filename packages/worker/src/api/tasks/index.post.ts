import { addDays, isValidDate, LIMITS, normalizeRepeat, occursOn, todayIn, type Repeat } from "@doubletask/shared";
import { defineHandler } from "nitro";
import { requireUser } from "../../utils/auth.ts";
import { publish } from "../../utils/bus.ts";
import { get, run } from "../../utils/db.ts";
import { body, fail, str } from "../../utils/http.ts";
import { isId, newId } from "../../utils/ids.ts";
import { createSeries, fillSeries, getSeries, toSeries } from "../../utils/series.ts";
import { settleCarryOver, syncDays } from "../../utils/sync.ts";
import { canPlan, getTask, madeAt, toTask } from "../../utils/tasks.ts";

/**
 * Add a task. With `repeat`, it becomes a repeating task starting that day: the
 * response is then the task for that day, or the repeating task itself if the
 * rule skips that day. `seriesId` puts back a removed occurrence (undo).
 */
export default defineHandler(async (event) => {
  const user = await requireUser(event);
  const input = await body<{ id: string; date: string; title: string; repeat: Repeat | null; seriesId: string }>(event);
  const title = str(input.title).slice(0, LIMITS.titleMax);
  let date = input.date;
  if (!title) fail(400, "Give your task a name.");
  if (!isValidDate(date)) fail(400, "Invalid date.");
  const rule = input.repeat == null ? null : normalizeRepeat(input.repeat);
  if (input.repeat != null && !rule) fail(400, "That repeat doesn't look right.");

  // Client-generated ids make creation idempotent when offline requests get replayed.
  // A repeating task that skips its first day reuses the id for the series.
  const id = isId(input.id) ? input.id : newId();
  const existing = await getTask(id);
  if (existing) {
    if (existing.user_id !== user.id) fail(409, "Task id conflict.");
    return toTask(existing);
  }
  const existingSeries = await getSeries(id);
  if (existingSeries) {
    if (existingSeries.user_id !== user.id) fail(409, "Task id conflict.");
    return toSeries(existingSeries, todayIn(user.timezone));
  }

  const now = Date.now();
  // The day and the plan's lock are as they were when it was added: earlier, for a task added offline.
  const at = madeAt(event, now);
  const today = todayIn(user.timezone, at);
  // Only a list that hadn't caught up with a new day yet (offline past midnight) offers a day that's over:
  // the task is meant for the day it was added on.
  if (date! < today) date = today;
  if (date! > addDays(today, 7)) fail(400, "You can plan up to a week ahead.");
  await syncDays(user, now);

  const stats = await get<{ count: number; max_pos: number | null }>(
    "SELECT COUNT(*) AS count, MAX(position) AS max_pos FROM tasks WHERE user_id = $1 AND date = $2",
    user.id, date!,
  );
  if ((stats?.count ?? 0) >= LIMITS.tasksPerDay) fail(400, `That's a lot! Keep it to ${LIMITS.tasksPerDay} tasks per day.`);

  let seriesId: string | null = null;
  const series = rule ? await createSeries(user, { id, title, rule, start: date! }, at) : undefined;
  if (series && occursOn(rule!, date!, date!)) seriesId = series.id;
  if (!series && isId(input.seriesId)) {
    // Undo: relink the occurrence, unless the repeating task is gone or already has one that day.
    const owner = await getSeries(input.seriesId);
    const taken = await get("SELECT 1 FROM tasks WHERE series_id = $1 AND date = $2", input.seriesId, date!);
    if (owner?.user_id === user.id && !taken) seriesId = owner.id;
  }

  if (!series || seriesId) {
    await run(
      `INSERT INTO tasks (id, user_id, date, title, status, position, late, series_id, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 'todo', $5, $6, $7, $8, $9)`,
      id, user.id, date!, title, (stats?.max_pos ?? 0) + 1, !canPlan(user, date!, at), seriesId, new Date(at), new Date(now),
    );
  }
  if (series) await fillSeries(user, series, now);
  const added = !series || seriesId ? await getTask(id) : undefined;
  // Added before its day ended, but only heard of now: it moves on to today, as it would have at midnight.
  if (added) await settleCarryOver(user, added, now);
  publish([user.id, user.buddy_id], { type: "tasks", userId: user.id });
  return added ? toTask((await getTask(id))!) : toSeries(series!, todayIn(user.timezone, now));
});
