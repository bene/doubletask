import { accountDeleted, passwordChanged, resetPassword, verifyEmail } from "@doubletask/emails";
import type { H3Event } from "nitro/h3";
import { publicUrl, sendMail } from "./mail.ts";
import { issueToken, TOKEN_HOURS } from "./tokens.ts";
import type { UserRow } from "./users.ts";

/** Where emails link to and load their logo and font from (packages/web/public/email). Callers check mailEnabled() first. */
function urls(event: H3Event) {
  const appUrl = publicUrl(event);
  if (!appUrl) throw new Error("APP_URL isn't set");
  return { appUrl, assetsUrl: `${appUrl}/email` };
}

const link = (appUrl: string, path: string, token: string) => `${appUrl}${path}?${new URLSearchParams({ token })}`;

export async function sendVerificationEmail(event: H3Event, user: UserRow) {
  const base = urls(event);
  const token = await issueToken(user, "verify_email");
  const email = await verifyEmail({
    ...base,
    name: user.name,
    email: user.email,
    url: link(base.appUrl, "/verify-email", token),
    validHours: TOKEN_HOURS.verify_email,
  });
  await sendMail(user.email, email);
}

export async function sendPasswordResetEmail(event: H3Event, user: UserRow) {
  const base = urls(event);
  const token = await issueToken(user, "reset_password");
  const email = await resetPassword({
    ...base,
    name: user.name,
    email: user.email,
    url: link(base.appUrl, "/reset-password", token),
    validHours: TOKEN_HOURS.reset_password,
  });
  await sendMail(user.email, email);
}

export async function sendPasswordChangedEmail(event: H3Event, user: UserRow) {
  const base = urls(event);
  const email = await passwordChanged({
    ...base,
    name: user.name,
    email: user.email,
    changedAt: Date.now(),
    timezone: user.timezone,
    resetUrl: `${base.appUrl}/forgot-password`,
  });
  await sendMail(user.email, email);
}

/** `user` is the row as it was before it was deleted. */
export async function sendAccountDeletedEmail(event: H3Event, user: UserRow) {
  const email = await accountDeleted({
    ...urls(event),
    name: user.name,
    email: user.email,
    deletedAt: Date.now(),
    timezone: user.timezone,
  });
  await sendMail(user.email, email);
}
