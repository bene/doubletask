import { defineHandler } from "nitro";
import { sendVerificationEmail } from "../../utils/account-mail.ts";
import { requireUser } from "../../utils/auth.ts";
import { fail } from "../../utils/http.ts";
import { mailEnabled } from "../../utils/mail.ts";
import { mayEmail } from "../../utils/tokens.ts";

export default defineHandler(async (event) => {
  const user = await requireUser(event);
  if (user.email_verified_at) fail(409, "Your email is already confirmed.");
  if (!mailEnabled()) fail(503, "This server can't send email.");
  if (!(await mayEmail(user.id, "verify_email"))) {
    fail(429, "We just sent you a link. Give it a minute, and check your spam folder.");
  }
  // Waits for the send, unlike signup, so a failure shows up where you asked for the email.
  try {
    await sendVerificationEmail(event, user);
  } catch (err) {
    console.error("[mail] Sending failed:", err);
    fail(502, "Couldn't send the email. Please try again in a bit.");
  }
  return { ok: true };
});
