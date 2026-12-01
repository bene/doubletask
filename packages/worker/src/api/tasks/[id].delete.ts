import { todayIn } from "@doubletask/shared";
import { defineHandler, getRouterParam } from "nitro/h3";
import { requireUser } from "../../utils/auth.ts";
import { publish } from "../../utils/bus.ts";
import { run } from "../../utils/db.ts";
import { fail } from "../../utils/http.ts";
import { canPlan, getTask } from "../../utils/tasks.ts";

export default defineHandler(async (event) => {
  const user = await requireUser(event);
  const task = await getTask(getRouterParam(event, "id") ?? "");
  // Already gone (e.g. a replayed offline request) counts as success.
  if (!task) return { ok: true };
  if (task.user_id !== user.id) fail(404, "Task not found.");
  if (task.date < todayIn(user.timezone)) fail(403, "That day is over.");
  if (!task.late && !canPlan(user, task.date)) {
    fail(403, "This plan is locked — planned tasks stay on the list. You can still finish it!");
  }
  await run("DELETE FROM tasks WHERE id = ?", task.id);
  publish([user.id, user.buddy_id], { type: "tasks", userId: user.id });
  return { ok: true };
});
