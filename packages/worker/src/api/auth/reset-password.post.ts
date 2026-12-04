import { LIMITS } from "@doubletask/shared";
import { defineHandler } from "nitro";
import { sendPasswordChangedEmail } from "../../utils/account-mail.ts";
import { endAllSessions, hashPassword, startSession } from "../../utils/auth.ts";
import { publish } from "../../utils/bus.ts";
import { run } from "../../utils/db.ts";
import { body, fail } from "../../utils/http.ts";
import { mailEnabled, sendInBackground } from "../../utils/mail.ts";
import { consumeToken } from "../../utils/tokens.ts";
import { getUser, toMe } from "../../utils/users.ts";

export default defineHandler(async (event) => {
  const input = await body<{ token: string; password: string }>(event);
  const password = typeof input.password === "string" ? input.password : "";
  if (password.length < LIMITS.passwordMin) fail(400, `Use at least ${LIMITS.passwordMin} characters for your password.`);

  const user = (await consumeToken(input.token, "reset_password")) ?? fail(410, "This link has expired or was already used.");
  // Opening the link proved the address is theirs.
  await run(
    "UPDATE users SET password_hash = $1, email_verified_at = COALESCE(email_verified_at, $2) WHERE id = $3",
    await hashPassword(password), new Date(), user.id,
  );
  // Anyone who knew the old password is signed out everywhere; this browser gets a fresh session.
  await endAllSessions(user.id);
  await startSession(event, user.id);
  // Open apps on the old sessions notice they're signed out.
  publish([user.id], { type: "buddy" });
  if (mailEnabled()) sendInBackground(event, sendPasswordChangedEmail(event, user));
  return toMe((await getUser(user.id))!);
});
