import { defineHandler, getRouterParam } from "nitro/h3";
import { get } from "../../utils/db.ts";
import { fail } from "../../utils/http.ts";

/** Public preview of who sent an invite link. */
export default defineHandler(async (event) => {
  const code = (getRouterParam(event, "code") ?? "").toUpperCase();
  const inviter = await get<{ name: string; color: string; buddy_id: string | null }>(
    "SELECT name, color, buddy_id FROM users WHERE invite_code = $1",
    code,
  );
  if (!inviter) fail(404, "This invite link isn't valid anymore.");
  return { name: inviter!.name, color: inviter!.color, available: !inviter!.buddy_id };
});
