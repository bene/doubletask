import { todayIn, type Series } from "@doubletask/shared";
import { defineHandler } from "nitro";
import { requireUser } from "../../utils/auth.ts";
import { seriesFor, toSeries } from "../../utils/series.ts";
import { syncDays } from "../../utils/sync.ts";

/** Your repeating tasks, soonest first. */
export default defineHandler(async (event): Promise<Series[]> => {
  const user = await requireUser(event);
  await syncDays(user);
  const today = todayIn(user.timezone);
  const list = (await seriesFor(user.id)).map((s) => toSeries(s, today));
  return list.sort((a, b) => (a.next ?? "9999").localeCompare(b.next ?? "9999") || a.title.localeCompare(b.title));
});
