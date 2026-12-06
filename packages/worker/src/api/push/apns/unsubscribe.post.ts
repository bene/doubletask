import { defineHandler } from "nitro";
import { requireUser } from "../../../utils/auth.ts";
import { run } from "../../../utils/db.ts";
import { body } from "../../../utils/http.ts";

/** Called by the iOS app when signing out, so the device stops getting this account's pushes. */
export default defineHandler(async (event) => {
  const user = await requireUser(event);
  const { token } = await body<{ token: string }>(event);
  await run("DELETE FROM apns_devices WHERE token = $1 AND user_id = $2", String(token ?? "").toLowerCase(), user.id);
  return { ok: true };
});
