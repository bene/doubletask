import { defineHandler } from "nitro";
import { requireUser } from "../utils/auth.ts";
import { buildOverview } from "../utils/tasks.ts";
import { getBuddy } from "../utils/users.ts";

export default defineHandler(async (event) => {
  const me = await requireUser(event);
  return buildOverview(me, await getBuddy(me));
});
