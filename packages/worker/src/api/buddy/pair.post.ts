import { defineHandler } from "nitro";
import { requireUser } from "../../utils/auth.ts";
import { get } from "../../utils/db.ts";
import { body, fail, str } from "../../utils/http.ts";
import { pairUsers } from "../../utils/pairing.ts";
import { toMe, type UserRow } from "../../utils/users.ts";

export default defineHandler(async (event) => {
  const user = await requireUser(event);
  const { code } = await body<{ code: string }>(event);
  const buddy = await get<UserRow>("SELECT * FROM users WHERE invite_code = $1", str(code).toUpperCase());
  if (!buddy) fail(404, "No one found with that code. Double-check it with your buddy.");
  await pairUsers(user, buddy!);
  return toMe(user);
});
