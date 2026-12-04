import { isValidTimeZone, LIMITS } from "@doubletask/shared";
import { defineHandler } from "nitro";
import { sendVerificationEmail } from "../../utils/account-mail.ts";
import { hashPassword, startSession } from "../../utils/auth.ts";
import { get, run } from "../../utils/db.ts";
import { body, fail, str } from "../../utils/http.ts";
import { newId, newInviteCode, randomColor } from "../../utils/ids.ts";
import { mailEnabled, sendInBackground } from "../../utils/mail.ts";
import { pairUsers } from "../../utils/pairing.ts";
import { getUser, toMe, type UserRow } from "../../utils/users.ts";

export default defineHandler(async (event) => {
  const input = await body<{ name: string; email: string; password: string; timezone: string; inviteCode: string }>(event);
  const name = str(input.name).slice(0, LIMITS.nameMax);
  const email = str(input.email).toLowerCase();
  const password = typeof input.password === "string" ? input.password : "";
  const timezone = isValidTimeZone(input.timezone) ? input.timezone : "UTC";

  if (!name) fail(400, "Tell us what to call you.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, "That email doesn't look right.");
  if (password.length < LIMITS.passwordMin) fail(400, `Use at least ${LIMITS.passwordMin} characters for your password.`);
  if (await get("SELECT 1 FROM users WHERE email = $1", email)) fail(409, "An account with this email already exists.");

  const inviteCode = str(input.inviteCode).toUpperCase();
  const inviter = inviteCode ? await get<UserRow>("SELECT * FROM users WHERE invite_code = $1", inviteCode) : undefined;

  let code = newInviteCode();
  while (await get("SELECT 1 FROM users WHERE invite_code = $1", code)) code = newInviteCode();

  const id = newId();
  await run(
    `INSERT INTO users (id, email, name, password_hash, timezone, color, invite_code, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    id, email, name, await hashPassword(password), timezone, randomColor(), code, new Date(),
  );
  const user = (await getUser(id))!;
  if (inviter && !inviter.buddy_id) await pairUsers(user, inviter);

  await startSession(event, id);
  if (mailEnabled()) sendInBackground(event, sendVerificationEmail(event, user));
  return toMe(user);
});
