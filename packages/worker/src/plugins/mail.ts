import { definePlugin } from "nitro";
import { mailMode } from "../utils/mail.ts";

/** Say at startup how emails go out: a missing setting otherwise only shows once someone needs an email. */
export default definePlugin(() => {
  const mode = mailMode();
  if (mode === "smtp") console.info("[mail] Sending email over SMTP");
  else if (mode === "log") console.info("[mail] SMTP_URL isn't set: emails are written to this log instead");
  else console.warn("[mail] Email is off. Set SMTP_URL and APP_URL to send verification and password reset emails.");
});
