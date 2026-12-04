import { addDays, computeStreak, isPerfect, todayIn, type History } from "@doubletask/shared";
import { defineHandler } from "nitro";
import { resolveWho } from "../utils/people.ts";
import { syncDays } from "../utils/sync.ts";
import { dayStats } from "../utils/tasks.ts";
import { toPublicUser } from "../utils/users.ts";

export default defineHandler(async (event): Promise<History> => {
  const { target } = await resolveWho(event);
  await syncDays(target);
  const today = todayIn(target.timezone);
  const stats = await dayStats(target.id);
  const from = addDays(today, -371);
  const days = stats.filter((d) => d.date >= from && d.date <= addDays(today, 1));
  const past = stats.filter((d) => d.date <= today);
  return {
    user: toPublicUser(target),
    today,
    days,
    streak: computeStreak(stats, today),
    totalDone: past.reduce((sum, d) => sum + d.done, 0),
    perfectDays: past.filter(isPerfect).length,
  };
});
