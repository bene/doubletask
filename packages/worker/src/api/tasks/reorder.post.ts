import { defineHandler } from "nitro";
import { requireUser } from "../../utils/auth.ts";
import { publish } from "../../utils/bus.ts";
import { run } from "../../utils/db.ts";
import { body, fail } from "../../utils/http.ts";
import { isId } from "../../utils/ids.ts";

export default defineHandler(async (event) => {
  const user = await requireUser(event);
  const { ids } = await body<{ ids: string[] }>(event);
  if (!Array.isArray(ids) || !ids.every(isId)) fail(400, "Expected a list of task ids.");
  // Positions follow the order of `ids`, starting at 1.
  await run("UPDATE tasks SET position = array_position($1::uuid[], id) WHERE user_id = $2 AND id = ANY($1::uuid[])", ids!, user.id);
  publish([user.id, user.buddy_id], { type: "tasks", userId: user.id });
  return { ok: true };
});
