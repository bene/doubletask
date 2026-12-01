import { defineHandler } from "nitro";
import { requireUser } from "../../utils/auth.ts";
import { publish } from "../../utils/bus.ts";
import { db } from "../../utils/db.ts";
import { body, fail } from "../../utils/http.ts";

export default defineHandler(async (event) => {
  const user = await requireUser(event);
  const { ids } = await body<{ ids: string[] }>(event);
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== "string")) fail(400, "Expected a list of task ids.");
  const database = await db();
  const stmt = database.prepare("UPDATE tasks SET position = ? WHERE id = ? AND user_id = ?");
  for (const [index, id] of ids!.entries()) await stmt.run(index + 1, id, user.id);
  publish([user.id, user.buddy_id], { type: "tasks", userId: user.id });
  return { ok: true };
});
