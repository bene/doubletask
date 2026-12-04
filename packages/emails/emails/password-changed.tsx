import { ActionButton, Badge, EmailLayout, LinkFallback, Note, Paragraph, Title, type EmailBaseProps } from "./_components/layout.tsx";
import { dateTime } from "./_components/format.ts";

export interface PasswordChangedProps extends EmailBaseProps {
  name: string;
  email: string;
  /** When the password was changed (epoch ms). */
  changedAt: number;
  /** The recipient's time zone, to show `changedAt` in. */
  timezone: string;
  /** Where to start a password reset, in case it wasn't them. */
  resetUrl: string;
}

export default function PasswordChanged({ name, email, changedAt, timezone, resetUrl, ...base }: PasswordChangedProps) {
  return (
    <EmailLayout
      {...base}
      preview="If this was you, you're all set."
      footer={<>This is a security notice for {email}. We send one whenever your password changes.</>}
    >
      <Badge emoji="🔒" />
      <Title>Your password was changed</Title>
      <Paragraph>
        Hi {name}, the password for your DoubleTask account, <b>{email}</b>, was changed on {dateTime(changedAt, timezone)}. Any other
        devices you were signed in on have been signed out.
      </Paragraph>
      <Paragraph>If this was you, you're all set.</Paragraph>
      <ActionButton href={resetUrl} variant="secondary">
        Wasn't you? Reset your password
      </ActionButton>
      <Note style={{ marginBottom: 0 }}>Resetting it signs out whoever changed it.</Note>
      <LinkFallback href={resetUrl} />
    </EmailLayout>
  );
}

PasswordChanged.PreviewProps = {
  name: "Alex",
  email: "alex@example.com",
  changedAt: Date.UTC(2026, 11, 4, 20, 41),
  timezone: "Europe/Berlin",
  resetUrl: "https://doubletask.app/forgot-password",
  appUrl: "https://doubletask.app",
} satisfies PasswordChangedProps;
