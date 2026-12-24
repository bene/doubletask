import { addDays, computeDuoStreak, type Task, type WidgetData, type WidgetPerson, type WidgetTask } from "@doubletask/shared";
import { defineHandler } from "nitro";
import { requireUser } from "../utils/auth.ts";
import { personOverview } from "../utils/overview.ts";
import { getBuddy } from "../utils/users.ts";

/** Enough weeks for the largest heatmap widget. */
const HEATMAP_DAYS = 26 * 7;

const isDue = (task: Task): task is Task & { status: WidgetTask["status"] } => task.status !== "done";

function toWidgetPerson({ user, today, streak, stats }: Awaited<ReturnType<typeof personOverview>>): WidgetPerson {
  const planned = today.tasks.filter((t) => !t.late);
  const from = addDays(today.date, -HEATMAP_DAYS);
  return {
    name: user.name,
    today: today.date,
    planned: planned.length,
    done: planned.filter((t) => t.status === "done").length,
    doing: today.tasks.find((t) => t.status === "doing")?.title ?? null,
    due: today.tasks
      .filter(isDue)
      .sort((a, b) => Number(b.status === "doing") - Number(a.status === "doing"))
      .map(({ id, title, status, late, carriedFrom }) => ({ id, title, status, late, carriedFrom })),
    streak: streak.current,
    days: stats.filter((d) => d.date >= from && d.date <= today.date),
  };
}

/** Today's progress and recent history for both buddies, for the iOS home screen widgets. */
export default defineHandler(async (event): Promise<WidgetData> => {
  const me = await requireUser(event);
  const buddy = await getBuddy(me);
  const now = Date.now();
  const mine = await personOverview(me, now);
  const theirs = buddy ? await personOverview(buddy, now) : null;
  return {
    me: toWidgetPerson(mine),
    buddy: theirs && toWidgetPerson(theirs),
    duoStreak: theirs ? computeDuoStreak(mine.stats, mine.today.date, theirs.stats, theirs.today.date) : 0,
    serverTime: now,
  };
});
