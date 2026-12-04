import { describeActivity, type Activity, type ActivityType } from "@doubletask/shared";
import { publish } from "./bus.ts";
import { run } from "./db.ts";
import { newId } from "./ids.ts";
import { sendPush, type PushPayload } from "./push.ts";
import { getUser, type UserRow } from "./users.ts";

interface NotifyInput {
  type: ActivityType;
  taskId?: string | null;
  taskTitle?: string | null;
  /** all_done: the day that got finished. */
  date?: string;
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
  // Toggling a task back and forth shouldn't spam the buddy: the activity table takes one
  // task_started and task_finished per task, and one all_done per day.
  const recorded = await run(
    `INSERT INTO activity (id, user_id, actor_id, type, task_id, date, task_title, emoji, meta, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT DO NOTHING`,
    activity.id, recipient.id, actor.id, activity.type, input.taskId ?? null, input.date ?? null, activity.taskTitle,
    activity.emoji, activity.meta ? JSON.stringify(activity.meta) : null, new Date(activity.createdAt),
  );
  if (!recorded) return;
  publish([recipient.id], { type: "activity", activity });

  const pref = PREF[input.type];
  if (pref && !recipient[pref]) return;
  const copy = describeActivity(activity);
  const payload: PushPayload = {
    title: copy.title,
    body: copy.body,
    tag: input.type === "cheer" ? `cheer-${activity.id}` : `buddy-${input.taskId ?? input.date ?? input.type}`,
    taskId: input.taskId ?? undefined,
    url: input.type === "nudge" ? "/plan" : input.type === "paired" || input.type === "unpaired" ? "/" : "/?view=buddy",
  };
  if (input.type === "task_started") payload.actions = [{ action: "cheer:💪", title: "Send 💪" }];
  if (input.type === "task_finished" || input.type === "all_done") payload.actions = [{ action: "cheer:👏", title: "Send 👏" }];
  await sendPush(recipient.id, payload).catch((err) => console.warn("[push]", err));
}
