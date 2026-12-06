import { defineHandler } from "nitro";
import { currentSessionHash, requireUser } from "../../../utils/auth.ts";
import { run } from "../../../utils/db.ts";
import { body, fail } from "../../../utils/http.ts";

/** The iOS app registers its APNs device token after each sign-in and launch. */
export default defineHandler(async (event) => {
  const user = await requireUser(event);
  const input = await body<{ token: string; environment: string }>(event);
  const token = typeof input.token === "string" ? input.token.toLowerCase() : "";
  if (!/^[0-9a-f]{64,200}$/.test(token)) fail(400, "Invalid device token.");
  if (input.environment !== "sandbox" && input.environment !== "production") fail(400, "Invalid APNs environment.");
  const sessionHash = currentSessionHash(event)!;
  // A device belongs to whoever signed in on it last.
  await run(
    `INSERT INTO apns_devices (token, user_id, session_hash, sandbox, created_at) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (token) DO UPDATE SET user_id = excluded.user_id, session_hash = excluded.session_hash, sandbox = excluded.sandbox`,
    token, user.id, sessionHash, input.environment === "sandbox", new Date(),
  );
  return { ok: true };
});
