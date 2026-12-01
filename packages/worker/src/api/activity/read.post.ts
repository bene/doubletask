import { defineHandler } from "nitro";
import { requireUser } from "../../utils/auth.ts";
import { run } from "../../utils/db.ts";

export default defineHandler(async (event) => {
  const user = await requireUser(event);
  await run("UPDATE activity SET read_at = ? WHERE user_id = ? AND read_at IS NULL", Date.now(), user.id);
  return { ok: true };
});
