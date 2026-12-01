import { computeStreak, LIMITS, todayIn, type TaskStatus } from "@doubletask/shared";
import { defineHandler, getRouterParam } from "nitro/h3";
import { requireUser } from "../../utils/auth.ts";
import { publish } from "../../utils/bus.ts";
import { run } from "../../utils/db.ts";
import { body, fail, str } from "../../utils/http.ts";
import { notify } from "../../utils/notify.ts";
import { canPlan, dayStats, getTask, tasksFor, toTask } from "../../utils/tasks.ts";

const STATUSES: TaskStatus[] = ["todo", "doing", "done"];

export default defineHandler(async (event) => {
  const user = await requireUser(event);
  const task = await getTask(getRouterParam(event, "id") ?? "");
  if (!task || task.user_id !== user.id) fail(404, "Task not found.");
  const t = task!;
  const input = await body<{ title: string; status: TaskStatus }>(event);
  const now = Date.now();
  const today = todayIn(user.timezone, now);

  if (input.title !== undefined) {
    const title = str(input.title).slice(0, LIMITS.titleMax);
    if (!title) fail(400, "Give your task a name.");
    if (!t.late && !canPlan(user, t.date, now)) fail(403, "This plan is locked — tasks can't be renamed anymore.");
    t.title = title;
  }

  const prevStatus = t.status;
  if (input.status !== undefined && input.status !== t.status) {
    if (!STATUSES.includes(input.status)) fail(400, "Unknown status.");
    if (t.date !== today) fail(403, t.date > today ? "This task is planned for later — focus on today." : "That day is over.");
    t.status = input.status;
    if (t.status === "doing") {
      t.started_at ??= now;
      t.completed_at = null;
      // One thing at a time: starting a task pauses whatever else was in progress.
      await run("UPDATE tasks SET status = 'todo', updated_at = ? WHERE user_id = ? AND date = ? AND status = 'doing' AND id != ?", now, user.id, t.date, t.id);
    } else if (t.status === "done") {
      t.started_at ??= now;
      t.completed_at = now;
    } else {
      t.completed_at = null;
    }
  }

  await run(
    "UPDATE tasks SET title = ?, status = ?, started_at = ?, completed_at = ?, updated_at = ? WHERE id = ?",
    t.title, t.status, t.started_at, t.completed_at, now, t.id,
  );
  publish([user.id, user.buddy_id], { type: "tasks", userId: user.id });

  if (t.status !== prevStatus && user.buddy_id) {
    if (t.status === "doing") {
      await notify(user, user.buddy_id, { type: "task_started", taskId: t.id, taskTitle: t.title });
    } else if (t.status === "done") {
      const day = await tasksFor(user.id, t.date);
      const done = day.filter((d) => d.status === "done").length;
      await notify(user, user.buddy_id, {
        type: "task_finished",
        taskId: t.id,
        taskTitle: t.title,
        meta: { done, total: day.length },
      });
      const planned = day.filter((d) => !d.late);
      if (!t.late && planned.length > 0 && planned.every((d) => d.status === "done")) {
        const streak = computeStreak(await dayStats(user.id), today);
        await notify(user, user.buddy_id, {
          type: "all_done",
          taskId: `all:${t.date}`,
          meta: { streak: streak.current, done, total: day.length },
        });
      }
    }
  }

  return toTask(t);
});
