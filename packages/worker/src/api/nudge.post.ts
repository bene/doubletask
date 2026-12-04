import { addDays, todayIn } from "@doubletask/shared";
import { defineHandler } from "nitro";
import { requireUser } from "../utils/auth.ts";
import { get, run } from "../utils/db.ts";
import { fail } from "../utils/http.ts";
import { notify } from "../utils/notify.ts";
import { syncDays } from "../utils/sync.ts";
import { getBuddy } from "../utils/users.ts";

/** Remind your buddy to plan tomorrow — once per evening. */
export default defineHandler(async (event) => {
  const user = await requireUser(event);
  const buddy = await getBuddy(user);
  if (!buddy) fail(400, "Pair with a buddy first.");
  await syncDays(buddy!);
  const tomorrow = addDays(todayIn(buddy!.timezone), 1);
  const planned = await get<{ n: number }>("SELECT COUNT(*) AS n FROM tasks WHERE user_id = $1 AND date = $2", buddy!.id, tomorrow);
  if (planned?.n) fail(409, `${buddy!.name} already planned tomorrow.`);
  const recorded = await run(
    "INSERT INTO reminders_sent (user_id, kind, date) VALUES ($1, 'nudge', $2) ON CONFLICT DO NOTHING",
    buddy!.id, tomorrow,
  );
  if (!recorded) fail(429, `You already nudged ${buddy!.name} today.`);
  await notify(user, buddy!.id, { type: "nudge" });
  return { ok: true };
});
