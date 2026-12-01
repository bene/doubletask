import { isValidTimeZone, LIMITS } from "@doubletask/shared";
import { defineHandler } from "nitro";
import { requireUser } from "../utils/auth.ts";
import { publish } from "../utils/bus.ts";
import { run } from "../utils/db.ts";
import { body, fail, str } from "../utils/http.ts";
import { AVATAR_COLORS } from "../utils/ids.ts";
import { getUser, toMe } from "../utils/users.ts";

const PREFS = {
  notifyStart: "notify_start",
  notifyFinish: "notify_finish",
  notifyCheer: "notify_cheer",
  notifyReminder: "notify_reminder",
} as const;

export default defineHandler(async (event) => {
  const user = await requireUser(event);
  const input = await body<{ name: string; timezone: string; color: string; prefs: Record<string, boolean> }>(event);
  const sets: string[] = [];
  const params: (string | number)[] = [];

  if (input.name !== undefined) {
    const name = str(input.name).slice(0, LIMITS.nameMax);
    if (!name) fail(400, "Your name can't be empty.");
    sets.push("name = ?");
    params.push(name);
  }
  if (input.timezone !== undefined) {
    if (!isValidTimeZone(input.timezone)) fail(400, "Unknown time zone.");
    sets.push("timezone = ?");
    params.push(input.timezone!);
  }
  if (input.color !== undefined) {
    if (!AVATAR_COLORS.includes(input.color as never)) fail(400, "Unknown color.");
    sets.push("color = ?");
    params.push(input.color!);
  }
  for (const [key, column] of Object.entries(PREFS)) {
    const value = input.prefs?.[key];
    if (typeof value === "boolean") {
      sets.push(`${column} = ?`);
      params.push(value ? 1 : 0);
    }
  }
  if (sets.length) await run(`UPDATE users SET ${sets.join(", ")} WHERE id = ?`, ...params, user.id);
  publish([user.id, user.buddy_id], { type: "buddy" });
  return toMe((await getUser(user.id))!);
});
