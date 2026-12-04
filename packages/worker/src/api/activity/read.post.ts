import { defineHandler } from "nitro";
import { requireUser } from "../../utils/auth.ts";
import { run } from "../../utils/db.ts";

export default defineHandler(async (event) => {
  const user = await requireUser(event);
  await run("UPDATE activity SET read_at = $1 WHERE user_id = $2 AND read_at IS NULL", new Date(), user.id);
  return { ok: true };
});
