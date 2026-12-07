import { defineHandler } from "nitro";
import { sendAccountDeletedEmail } from "../utils/account-mail.ts";
import { endSession, requireUser, verifyPassword } from "../utils/auth.ts";
import { publish } from "../utils/bus.ts";
import { run } from "../utils/db.ts";
import { body, fail } from "../utils/http.ts";
import { mailEnabled, sendInBackground } from "../utils/mail.ts";
import { unpairUser } from "../utils/pairing.ts";

/**
 * Delete the signed-in account and everything in it. It takes the password again, so an unlocked
 * phone or a stolen session isn't enough.
 */
export default defineHandler(async (event) => {
  const user = await requireUser(event);
  const input = await body<{ password: string }>(event);
  const password = typeof input.password === "string" ? input.password : "";
  // 403, not 401: the session is fine, and the apps take a 401 to mean they've been signed out.
  if (!(await verifyPassword(password, user.password_hash))) fail(403, "That password isn't right.");

  // The buddy gets the usual "ended your buddy pairing" push and toast. The activity it records for them
  // goes with the account below, like everything else this account did in their feed.
  await unpairUser(user);
  // Everything else is tied to the user with ON DELETE CASCADE: sessions, emailed links, tasks, repeating
  // tasks, activity (theirs and their part of the buddy's), push subscriptions, iPhones and reminders.
  await run("DELETE FROM users WHERE id = $1", user.id);
  await endSession(event);
  // Other devices still showing the account notice they're signed out.
  publish([user.id], { type: "buddy" });
  // Only to a confirmed address: anyone can sign up with someone else's.
  if (mailEnabled() && user.email_verified_at) sendInBackground(event, sendAccountDeletedEmail(event, user));
  return { ok: true };
});
