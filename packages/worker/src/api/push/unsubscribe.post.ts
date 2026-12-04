import { defineHandler } from "nitro";
import { requireUser } from "../../utils/auth.ts";
import { run } from "../../utils/db.ts";
import { body } from "../../utils/http.ts";

export default defineHandler(async (event) => {
  const user = await requireUser(event);
  const { endpoint } = await body<{ endpoint: string }>(event);
  await run("DELETE FROM push_subscriptions WHERE endpoint = $1 AND user_id = $2", String(endpoint ?? ""), user.id);
  return { ok: true };
});
