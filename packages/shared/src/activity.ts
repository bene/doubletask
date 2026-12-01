import type { Activity } from "./types.ts";

/** Human copy for an activity — shared by the in-app feed and push notifications. */
export function describeActivity(a: Pick<Activity, "type" | "actorName" | "taskTitle" | "emoji" | "meta">) {
  const name = a.actorName.split(/\s+/)[0] || a.actorName;
  const task = a.taskTitle ? `“${a.taskTitle}”` : "a task";
  const progress = a.meta?.total ? `${a.meta.done ?? 0} of ${a.meta.total} done today.` : "";
  switch (a.type) {
    case "task_started":
      return { icon: "▶️", title: `${name} started ${task}`, body: "Working side by side — start one of yours too." };
    case "task_finished":
      return { icon: "✅", title: `${name} finished ${task}`, body: progress || "One more off the list." };
    case "all_done": {
      const streak = a.meta?.streak ?? 0;
      return {
        icon: "🔥",
        title: `${name} finished everything today!`,
        body: streak > 1 ? `That's a ${streak}-day streak. Your turn?` : "A perfect day. Your turn?",
      };
    }
    case "cheer":
      return {
        icon: a.emoji ?? "👏",
        title: `${name} sent you ${a.emoji ?? "👏"}`,
        body: a.taskTitle ? `For ${task}` : "Keep going — you've got this.",
      };
    case "nudge":
      return { icon: "⏰", title: `${name} nudged you to plan tomorrow`, body: "Your plan locks at 10 PM — add your tasks now." };
    case "paired":
      return { icon: "🤝", title: `You're paired with ${name}`, body: "Plan tomorrow together before 10 PM." };
    case "unpaired":
      return { icon: "👋", title: `${name} ended your buddy pairing`, body: "Invite a new buddy to keep going." };
  }
}
