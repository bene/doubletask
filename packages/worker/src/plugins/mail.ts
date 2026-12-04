import { definePlugin } from "nitro";
import { mailMode, smtpUrl } from "../utils/mail.ts";

/** Say at startup how emails go out: a missing setting otherwise only shows once someone needs an email. */
export default definePlugin(() => {
  // Without quoting SMTP_URL: it holds the password.
  if (process.env.SMTP_URL && !smtpUrl()) {
    console.warn(
      "[mail] SMTP_URL isn't a valid smtp:// or smtps:// URL, like smtps://user:password@smtp.example.com:465. " +
        "Check the host, and URL-encode special characters in the user name and password.",
    );
  }
  const mode = mailMode();
  if (mode === "smtp") console.info("[mail] Sending email over SMTP");
  else if (mode === "log") console.info("[mail] No valid SMTP_URL: emails are written to this log instead");
  else console.warn("[mail] Email is off. Set SMTP_URL and APP_URL to send verification and password reset emails.");
});
