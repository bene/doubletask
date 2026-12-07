import { todayIn } from "@doubletask/shared";
import { defineHandler, getRouterParam } from "nitro/h3";
import { requireUser } from "../../utils/auth.ts";
import { publish } from "../../utils/bus.ts";
import { run } from "../../utils/db.ts";
import { fail } from "../../utils/http.ts";
import { keepBehind, syncDays, taskOn } from "../../utils/sync.ts";
import { canChange, getTask, madeAt } from "../../utils/tasks.ts";

export default defineHandler(async (event) => {
  const user = await requireUser(event);
  const now = Date.now();
  // The day and the plan's lock are as they were when it was removed: earlier, for a task removed offline.
  const at = madeAt(event, now);
  const today = todayIn(user.timezone, at);
  await syncDays(user, now);
  const found = await getTask(getRouterParam(event, "id") ?? "");
  // Already gone (e.g. a replayed offline request) counts as success.
  if (!found) return { ok: true };
  if (found.user_id !== user.id) fail(404, "Task not found.");
  // Removed from a list that hadn't caught up with a new day, it's meant for where the task has moved on to.
  const task = await taskOn(found, today);
  if (task.date < today) fail(403, "That day is over.");
  if (!canChange(user, task, at)) {
    fail(403, "This plan is locked — planned tasks stay on the list. You can still finish it!");
  }
  // Removed before its day ended, but only heard of now: it shouldn't have moved on to today either.
  if (task.date < todayIn(user.timezone, now)) await keepBehind(task);
  await run("DELETE FROM tasks WHERE id = $1", task.id);
  publish([user.id, user.buddy_id], { type: "tasks", userId: user.id });
  return { ok: true };
});
