import { addDays, isValidDate, LIMITS, todayIn } from "@doubletask/shared";
import { defineHandler } from "nitro";
import { requireUser } from "../../utils/auth.ts";
import { publish } from "../../utils/bus.ts";
import { get, run } from "../../utils/db.ts";
import { body, fail, str } from "../../utils/http.ts";
import { newId } from "../../utils/ids.ts";
import { canPlan, getTask, toTask } from "../../utils/tasks.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default defineHandler(async (event) => {
  const user = await requireUser(event);
  const input = await body<{ id: string; date: string; title: string }>(event);
  const title = str(input.title).slice(0, LIMITS.titleMax);
  const date = input.date;
  if (!title) fail(400, "Give your task a name.");
  if (!isValidDate(date)) fail(400, "Invalid date.");

  // Client-generated ids make creation idempotent when offline requests get replayed.
  const id = typeof input.id === "string" && UUID_RE.test(input.id) ? input.id : newId();
  const existing = await getTask(id);
  if (existing) {
    if (existing.user_id !== user.id) fail(409, "Task id conflict.");
    return toTask(existing);
  }

  const today = todayIn(user.timezone);
  if (date! < today) fail(400, "That day is already over.");
  if (date! > addDays(today, 7)) fail(400, "You can plan up to a week ahead.");

  const stats = await get<{ count: number; maxPos: number | null }>(
    "SELECT COUNT(*) AS count, MAX(position) AS maxPos FROM tasks WHERE user_id = ? AND date = ?",
    user.id, date!,
  );
  if ((stats?.count ?? 0) >= LIMITS.tasksPerDay) fail(400, `That's a lot! Keep it to ${LIMITS.tasksPerDay} tasks per day.`);

  const now = Date.now();
  const late = canPlan(user, date!, now) ? 0 : 1;
  await run(
    `INSERT INTO tasks (id, user_id, date, title, status, position, late, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'todo', ?, ?, ?, ?)`,
    id, user.id, date!, title, (stats?.maxPos ?? 0) + 1, late, now, now,
  );
  publish([user.id, user.buddy_id], { type: "tasks", userId: user.id });
  return toTask((await getTask(id))!);
});
