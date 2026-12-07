import { createElement, type FunctionComponent } from "react";
import { render, toPlainText } from "react-email";
import AccountDeleted, { type AccountDeletedProps } from "../emails/account-deleted.tsx";
import PasswordChanged, { type PasswordChangedProps } from "../emails/password-changed.tsx";
import ResetPassword, { type ResetPasswordProps } from "../emails/reset-password.tsx";
import VerifyEmail, { type VerifyEmailProps } from "../emails/verify-email.tsx";

export type { AccountDeletedProps, PasswordChangedProps, ResetPasswordProps, VerifyEmailProps };

/** A rendered email, ready to send. */
export interface Email {
  subject: string;
  html: string;
  text: string;
}

async function build<P extends object>(template: FunctionComponent<P>, subject: string, props: P): Promise<Email> {
  const html = await render(createElement(template, props));
  // Headings keep their case: html-to-text shouts them by default.
  const text = toPlainText(html, { selectors: [{ selector: "h1", options: { uppercase: false } }] });
  return { subject, html, text };
}

export const verifyEmail = (props: VerifyEmailProps) => build(VerifyEmail, "Confirm your email for DoubleTask", props);

export const resetPassword = (props: ResetPasswordProps) => build(ResetPassword, "Reset your DoubleTask password", props);

export const passwordChanged = (props: PasswordChangedProps) =>
  build(PasswordChanged, "Your DoubleTask password was changed", props);

export const accountDeleted = (props: AccountDeletedProps) => build(AccountDeleted, "Your DoubleTask account was deleted", props);
