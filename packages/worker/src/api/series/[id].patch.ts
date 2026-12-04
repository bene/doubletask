import { LIMITS, normalizeRepeat, todayIn, type Repeat } from "@doubletask/shared";
import { defineHandler, getRouterParam } from "nitro/h3";
import { requireUser } from "../../utils/auth.ts";
import { publish } from "../../utils/bus.ts";
import { body, fail, str } from "../../utils/http.ts";
import { changeSeries, getSeries, renameSeries, toSeries } from "../../utils/series.ts";

/** Rename a repeating task or change how it repeats (`repeat: null` stops it). */
export default defineHandler(async (event) => {
  const user = await requireUser(event);
  const series = await getSeries(getRouterParam(event, "id") ?? "");
  if (!series || series.user_id !== user.id) fail(404, "That repeating task is gone.");
  const s = series!;
  const input = await body<{ title: string; repeat: Repeat | null }>(event);
  const now = Date.now();

  if (input.title !== undefined) {
    const title = str(input.title).slice(0, LIMITS.titleMax);
    if (!title) fail(400, "Give your task a name.");
    if (title !== s.title) await renameSeries(user, s, title, now);
    s.title = title;
  }
  if (input.repeat !== undefined) {
    const rule = input.repeat === null ? null : normalizeRepeat(input.repeat);
    if (input.repeat !== null && !rule) fail(400, "That repeat doesn't look right.");
    await changeSeries(user, s, rule, {}, now);
    if (!rule) {
      publish([user.id, user.buddy_id], { type: "tasks", userId: user.id });
      return { ok: true };
    }
  }
  publish([user.id, user.buddy_id], { type: "tasks", userId: user.id });
  return toSeries(s, todayIn(user.timezone, now));
});
