import { defineHandler } from "nitro";
import { sendPasswordResetEmail } from "../../utils/account-mail.ts";
import { get } from "../../utils/db.ts";
import { body, fail, str } from "../../utils/http.ts";
import { mailEnabled, sendInBackground } from "../../utils/mail.ts";
import { mayEmail } from "../../utils/tokens.ts";
import type { UserRow } from "../../utils/users.ts";

export default defineHandler(async (event) => {
  const input = await body<{ email: string }>(event);
  const email = str(input.email).toLowerCase();
  if (!email) fail(400, "Enter the email you signed up with.");
  if (!mailEnabled()) fail(503, "This server can't send email, so passwords can't be reset here. Ask whoever runs it for help.");

  const user = await get<UserRow>("SELECT * FROM users WHERE email = $1", email);
  // The answer, and how long it takes, is the same whether or not the account exists,
  // so this can't be used to find out who has one.
  if (user) {
    sendInBackground(
      event,
      (async () => {
        if (await mayEmail(user.id, "reset_password")) await sendPasswordResetEmail(event, user);
      })(),
    );
  }
  return { ok: true };
});
