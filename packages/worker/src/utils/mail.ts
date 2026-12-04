import type { Email } from "@doubletask/emails";
import type { H3Event } from "nitro/h3";
import { createTransport, type Transporter } from "nodemailer";

/**
 * SMTP_URL, if it's a usable smtp:// or smtps:// URL. It holds the SMTP password, so it's checked
 * here rather than by Nodemailer, whose parse error would quote it in the log. Never log it.
 */
export function smtpUrl() {
  const raw = process.env.SMTP_URL?.trim();
  if (!raw || !URL.canParse(raw)) return undefined;
  const url = new URL(raw);
  return (url.protocol === "smtp:" || url.protocol === "smtps:") && url.hostname ? raw : undefined;
}

/**
 * - `smtp`: emails go out through SMTP_URL.
 * - `log`: in dev without a valid SMTP_URL, emails (links included) are written to the server log.
 * - `off`: in production, a valid SMTP_URL and APP_URL are both needed.
 */
export function mailMode(): "smtp" | "log" | "off" {
  if (smtpUrl() && (process.env.APP_URL || import.meta.dev)) return "smtp";
  return import.meta.dev ? "log" : "off";
}

/** Whether emails reach anyone. Without them, nobody can confirm an address or reset a password. */
export const mailEnabled = () => mailMode() !== "off";

/**
 * The app's public URL, for links in emails. Production takes it from APP_URL only: the
 * request's Host header is up to the client, so a reset link built from it could point anywhere.
 */
export function publicUrl(event: H3Event) {
  const configured = process.env.APP_URL?.trim().replace(/\/+$/, "");
  return configured || (import.meta.dev ? event.url.origin : undefined);
}

function sender() {
  if (process.env.MAIL_FROM) return process.env.MAIL_FROM;
  const host = process.env.APP_URL ? new URL(process.env.APP_URL).hostname : "localhost";
  return `DoubleTask <noreply@${host}>`;
}

let transport: Transporter | undefined;

export async function sendMail(to: string, email: Email) {
  switch (mailMode()) {
    case "smtp":
      transport ??= createTransport(smtpUrl()!);
      await transport.sendMail({ from: sender(), to, subject: email.subject, html: email.html, text: email.text });
      return;
    case "log":
      console.info(`[mail] To: ${to}\n[mail] Subject: ${email.subject}\n\n${email.text}\n`);
      return;
    case "off":
      console.warn(`[mail] Not sending "${email.subject}": email is off (see the message at startup).`);
  }
}

/** Send after the response, so it doesn't wait on SMTP (or give away whether an account exists). */
export function sendInBackground(event: H3Event, sending: Promise<void>) {
  event.waitUntil(sending.catch((err) => console.error("[mail] Sending failed:", err)));
}
