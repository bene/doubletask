import { computeStreak, LIMITS, normalizeRepeat, todayIn, type Repeat, type TaskStatus } from "@doubletask/shared";
import { defineHandler, getRouterParam } from "nitro/h3";
import { requireUser } from "../../utils/auth.ts";
import { publish } from "../../utils/bus.ts";
import { run } from "../../utils/db.ts";
import { body, fail, str } from "../../utils/http.ts";
import { notify } from "../../utils/notify.ts";
import { changeSeries, createSeries, fillSeries, getSeries, renameSeries } from "../../utils/series.ts";
import { settleCarryOver, syncDays, taskOn } from "../../utils/sync.ts";
import { canChange, dayStats, getTask, madeAt, tasksFor, toTask } from "../../utils/tasks.ts";

const STATUSES: TaskStatus[] = ["todo", "doing", "done"];

export default defineHandler(async (event) => {
  const user = await requireUser(event);
  const now = Date.now();
  // The day and the plan's lock are as they were when the change was made: earlier, for one made offline.
  const at = madeAt(event, now);
  const today = todayIn(user.timezone, at);
  await syncDays(user, now);
  const task = await getTask(getRouterParam(event, "id") ?? "");
  if (!task || task.user_id !== user.id) fail(404, "Task not found.");
  // Made on a list that hadn't caught up with a new day, it's meant for where the task has moved on to.
  const t = await taskOn(task!, today);
  const input = await body<{ title: string; status: TaskStatus; repeat: Repeat | null }>(event);

  const prevTitle = t.title;
  if (input.title !== undefined) {
    const title = str(input.title).slice(0, LIMITS.titleMax);
    if (!title) fail(400, "Give your task a name.");
    if (!canChange(user, t, at)) fail(403, "This plan is locked — tasks can't be renamed anymore.");
    t.title = title;
  }

  // Make it repeat, change how, or stop (null). Repeats are anchored on this task's day.
  if (input.repeat !== undefined) {
    if (t.date < today) fail(403, "That day is over.");
    const rule = input.repeat === null ? null : normalizeRepeat(input.repeat);
    if (input.repeat !== null && !rule) fail(400, "That repeat doesn't look right.");
    const series = t.series_id ? await getSeries(t.series_id) : undefined;
    if (series) {
      await changeSeries(user, series, rule, { anchor: t.date, keepTaskId: t.id }, now, at);
      if (!rule) t.series_id = null;
    } else if (rule) {
      const created = await createSeries(user, { title: t.title, rule, start: t.date }, at);
      t.series_id = created.id;
      await run("UPDATE tasks SET series_id = $1 WHERE id = $2", created.id, t.id);
      await fillSeries(user, created, now);
    }
  }

  const prevStatus = t.status;
  if (input.status !== undefined && input.status !== t.status) {
    if (!STATUSES.includes(input.status)) fail(400, "Unknown status.");
    if (t.date !== today) fail(403, t.date > today ? "This task is planned for later — focus on today." : "That day is over.");
    t.status = input.status;
    if (t.status === "doing") {
      t.started_at ??= new Date(at);
      t.completed_at = null;
      // One thing at a time: starting a task pauses whatever else was in progress.
      await run("UPDATE tasks SET status = 'todo', updated_at = $1 WHERE user_id = $2 AND date = $3 AND status = 'doing' AND id != $4", new Date(now), user.id, t.date, t.id);
    } else if (t.status === "done") {
      t.started_at ??= new Date(at);
      t.completed_at = new Date(at);
    } else {
      t.completed_at = null;
    }
  }

  await run(
    "UPDATE tasks SET title = $1, status = $2, started_at = $3, completed_at = $4, updated_at = $5 WHERE id = $6",
    t.title, t.status, t.started_at, t.completed_at, new Date(now), t.id,
  );
  // A repeating task is one task that keeps coming back: renaming it renames the upcoming ones too.
  if (t.title !== prevTitle && t.series_id) {
    const series = await getSeries(t.series_id);
    if (series) await renameSeries(user, series, t.title, now, at);
  }
  // Changed before its day ended, but only heard of now: whether it moved on to today is settled again.
  if (t.status !== prevStatus || t.title !== prevTitle || input.repeat !== undefined) await settleCarryOver(user, t, now);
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
        const streak = computeStreak(await dayStats(user.id), todayIn(user.timezone, now));
        await notify(user, user.buddy_id, {
          type: "all_done",
          date: t.date,
          meta: { streak: streak.current, done, total: day.length },
        });
      }
    }
  }

  return toTask((await getTask(t.id))!);
});
