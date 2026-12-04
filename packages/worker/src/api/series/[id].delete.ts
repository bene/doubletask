import { defineHandler, getRouterParam } from "nitro/h3";
import { requireUser } from "../../utils/auth.ts";
import { publish } from "../../utils/bus.ts";
import { fail } from "../../utils/http.ts";
import { changeSeries, getSeries } from "../../utils/series.ts";

/** Stop repeating. Upcoming untouched occurrences on days that aren't locked go too; the rest stay as one-offs. */
export default defineHandler(async (event) => {
  const user = await requireUser(event);
  const series = await getSeries(getRouterParam(event, "id") ?? "");
  if (!series) return { ok: true };
  if (series.user_id !== user.id) fail(404, "That repeating task is gone.");
  await changeSeries(user, series, null, {}, Date.now());
  publish([user.id, user.buddy_id], { type: "tasks", userId: user.id });
  return { ok: true };
});
