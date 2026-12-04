import { addDays, PLAN_DEADLINE_HOUR, todayIn, zonedParts } from "@doubletask/shared";
import { defineTask } from "nitro/task";
import { all, get, run } from "../../utils/db.ts";
import { sendPush } from "../../utils/push.ts";
import { syncDays } from "../../utils/sync.ts";
import type { UserRow } from "../../utils/users.ts";

/** One hour before the planning deadline, nudge anyone who hasn't planned tomorrow yet. */
export default defineTask({
  meta: {
    name: "reminders:plan",
    description: "Remind people to plan tomorrow before the 10 PM deadline",
  },
  async run() {
    const now = Date.now();
    const users = await all<UserRow>("SELECT * FROM users WHERE buddy_id IS NOT NULL AND notify_reminder");
    let sent = 0;
    for (const user of users) {
      if (zonedParts(now, user.timezone).hour !== PLAN_DEADLINE_HOUR - 1) continue;
      // Repeating tasks may already have planned tomorrow.
      await syncDays(user, now);
      const tomorrow = addDays(todayIn(user.timezone, now), 1);
      const planned = await get<{ n: number }>(
        "SELECT COUNT(*) AS n FROM tasks WHERE user_id = $1 AND date = $2 AND NOT late",
        user.id, tomorrow,
      );
      if (planned?.n) continue;
      const recorded = await run(
        "INSERT INTO reminders_sent (user_id, kind, date) VALUES ($1, 'plan', $2) ON CONFLICT DO NOTHING",
        user.id, tomorrow,
      );
      if (!recorded) continue;
      const buddy = await get<{ name: string }>("SELECT name FROM users WHERE id = $1", user.buddy_id);
      await sendPush(user.id, {
        title: "⏰ One hour left to plan tomorrow",
        body: buddy ? `${buddy.name} is counting on you. Your plan locks at 10 PM.` : "Your plan locks at 10 PM.",
        tag: `plan-${tomorrow}`,
        url: "/plan",
      });
      sent++;
    }
    return { result: { sent } };
  },
});
