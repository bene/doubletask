import { ActionButton, Badge, EmailLayout, LinkFallback, Note, Paragraph, Title, type EmailBaseProps } from "./_components/layout.tsx";
import { hours } from "./_components/format.ts";

export interface ResetPasswordProps extends EmailBaseProps {
  name: string;
  email: string;
  /** The reset link. */
  url: string;
  /** How long the link works. */
  validHours: number;
}

export default function ResetPassword({ name, email, url, validHours, ...base }: ResetPasswordProps) {
  return (
    <EmailLayout
      {...base}
      preview={`Choose a new password. This link expires in ${hours(validHours)}.`}
      footer={<>You're getting this email because a password reset was requested for {email} on DoubleTask.</>}
    >
      <Badge emoji="🔑" />
      <Title>Reset your password</Title>
      <Paragraph>
        Hi {name}, someone asked to reset the password for your DoubleTask account, <b>{email}</b>. If that was you, choose a new
        one here:
      </Paragraph>
      <ActionButton href={url}>Choose a new password</ActionButton>
      <Note>This link works once and expires in {hours(validHours)}.</Note>
      <Note style={{ marginBottom: 0 }}>Didn't ask for this? Ignore this email and your password stays the same.</Note>
      <LinkFallback href={url} />
    </EmailLayout>
  );
}

ResetPassword.PreviewProps = {
  name: "Alex",
  email: "alex@example.com",
  url: "https://doubletask.app/reset-password?token=preview",
  validHours: 1,
  appUrl: "https://doubletask.app",
} satisfies ResetPasswordProps;
