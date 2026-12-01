import { CHEER_EMOJIS } from "@doubletask/shared";
import { defineHandler } from "nitro";
import { requireUser } from "../utils/auth.ts";
import { body, fail } from "../utils/http.ts";
import { notify } from "../utils/notify.ts";
import { getTask } from "../utils/tasks.ts";

const lastCheer = new Map<string, number>();

export default defineHandler(async (event) => {
  const user = await requireUser(event);
  if (!user.buddy_id) fail(400, "Pair with a buddy first.");
  const input = await body<{ emoji: string; taskId: string }>(event);
  const emoji = CHEER_EMOJIS.find((e) => e === input.emoji) ?? "👏";
  if (Date.now() - (lastCheer.get(user.id) ?? 0) < 1500) fail(429, "Easy there — one cheer at a time!");
  lastCheer.set(user.id, Date.now());

  const task = input.taskId ? await getTask(input.taskId) : undefined;
  const taskTitle = task && task.user_id === user.buddy_id ? task.title : null;
  await notify(user, user.buddy_id, { type: "cheer", emoji, taskId: task?.id ?? null, taskTitle });
  return { ok: true };
});
