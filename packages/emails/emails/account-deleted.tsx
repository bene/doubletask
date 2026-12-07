import { Badge, EmailLayout, Paragraph, Title, type EmailBaseProps } from "./_components/layout.tsx";
import { dateTime } from "./_components/format.ts";

export interface AccountDeletedProps extends EmailBaseProps {
  name: string;
  email: string;
  /** When the account was deleted (epoch ms). */
  deletedAt: number;
  /** The recipient's time zone, to show `deletedAt` in. */
  timezone: string;
}

export default function AccountDeleted({ name, email, deletedAt, timezone, ...base }: AccountDeletedProps) {
  return (
    <EmailLayout
      {...base}
      preview="Your tasks, streaks and activity are gone."
      footer={<>This is the last email DoubleTask sends to {email}.</>}
    >
      <Badge emoji="👋" />
      <Title>Your account was deleted</Title>
      <Paragraph>
        Hi {name}, your DoubleTask account, <b>{email}</b>, was deleted on {dateTime(deletedAt, timezone)}. Your tasks, repeating tasks,
        streaks and activity are gone, and you've been signed out everywhere.
      </Paragraph>
      <Paragraph style={{ marginBottom: 0 }}>Thanks for doubling up. If you ever want to come back, you can sign up again with an invite.</Paragraph>
    </EmailLayout>
  );
}

AccountDeleted.PreviewProps = {
  name: "Alex",
  email: "alex@example.com",
  deletedAt: Date.UTC(2026, 11, 4, 20, 41),
  timezone: "Europe/Berlin",
  appUrl: "https://doubletask.app",
} satisfies AccountDeletedProps;
