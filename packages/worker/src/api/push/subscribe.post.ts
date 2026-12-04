import { defineHandler } from "nitro";
import { requireUser } from "../../utils/auth.ts";
import { run } from "../../utils/db.ts";
import { body, fail } from "../../utils/http.ts";

export default defineHandler(async (event) => {
  const user = await requireUser(event);
  const sub = await body<{ endpoint: string; keys: { p256dh: string; auth: string } }>(event);
  if (typeof sub.endpoint !== "string" || !sub.endpoint.startsWith("https://") || !sub.keys?.p256dh || !sub.keys?.auth) {
    fail(400, "Invalid push subscription.");
  }
  await run(
    `INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, created_at) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`,
    sub.endpoint!, user.id, sub.keys!.p256dh, sub.keys!.auth, new Date(),
  );
  return { ok: true };
});
