import { describeActivity, type Activity, type ActivityType } from "@doubletask/shared";
import { publish } from "./bus.ts";
import { get, run } from "./db.ts";
import { newId } from "./ids.ts";
import { sendPush, type PushPayload } from "./push.ts";
import { getUser, type UserRow } from "./users.ts";

interface NotifyInput {
  type: ActivityType;
  taskId?: string | null;
  taskTitle?: string | null;
  emoji?: string | null;
  meta?: Activity["meta"];
}

const PREF: Record<ActivityType, keyof UserRow | null> = {
  task_started: "notify_start",
  task_finished: "notify_finish",
  all_done: "notify_finish",
  cheer: "notify_cheer",
  nudge: "notify_reminder",
  paired: null,
  unpaired: null,
};

/** Record an activity for `recipientId`, stream it live and send a push notification. */
export async function notify(actor: UserRow, recipientId: string | null | undefined, input: NotifyInput) {
  if (!recipientId) return;
  const recipient = await getUser(recipientId);
  if (!recipient) return;

  // Toggling a task back and forth shouldn't spam the buddy.
  if (input.taskId && input.type !== "cheer") {
    const seen = await get("SELECT 1 FROM activity WHERE user_id = ? AND type = ? AND task_id = ?", recipient.id, input.type, input.taskId);
    if (seen) return;
  }

  const activity: Activity = {
    id: newId(),
    type: input.type,
    actorId: actor.id,
    actorName: actor.name,
    taskTitle: input.taskTitle ?? null,
    emoji: input.emoji ?? null,
    meta: input.meta ?? null,
    createdAt: Date.now(),
    read: false,
  };
  await run(
    `INSERT INTO activity (id, user_id, actor_id, type, task_id, task_title, emoji, meta, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    activity.id, recipient.id, actor.id, activity.type, input.taskId ?? null, activity.taskTitle,
    activity.emoji, activity.meta ? JSON.stringify(activity.meta) : null, activity.createdAt,
  );
  publish([recipient.id], { type: "activity", activity });

  const pref = PREF[input.type];
  if (pref && !recipient[pref]) return;
  const copy = describeActivity(activity);
  const payload: PushPayload = {
    title: copy.title,
    body: copy.body,
    tag: input.type === "cheer" ? `cheer-${activity.id}` : `buddy-${input.taskId ?? input.type}`,
    taskId: input.taskId ?? undefined,
    url: input.type === "nudge" ? "/plan" : input.type === "paired" || input.type === "unpaired" ? "/" : "/?view=buddy",
  };
  if (input.type === "task_started") payload.actions = [{ action: "cheer:💪", title: "Send 💪" }];
  if (input.type === "task_finished" || input.type === "all_done") payload.actions = [{ action: "cheer:👏", title: "Send 👏" }];
  await sendPush(recipient.id, payload).catch((err) => console.warn("[push]", err));
}
