import { defineHandler } from "nitro";
import { startSession, verifyPassword } from "../../utils/auth.ts";
import { get } from "../../utils/db.ts";
import { body, fail, str } from "../../utils/http.ts";
import { toMe, type UserRow } from "../../utils/users.ts";

export default defineHandler(async (event) => {
  const input = await body<{ email: string; password: string }>(event);
  const user = await get<UserRow>("SELECT * FROM users WHERE email = $1", str(input.email).toLowerCase());
  const ok = user && (await verifyPassword(String(input.password ?? ""), user.password_hash));
  if (!ok) fail(401, "Email or password is incorrect.");
  await startSession(event, user!.id);
  return toMe(user!);
});
