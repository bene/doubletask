import { ActionButton, Badge, EmailLayout, LinkFallback, Note, Paragraph, Title, type EmailBaseProps } from "./_components/layout.tsx";
import { hours } from "./_components/format.ts";

export interface VerifyEmailProps extends EmailBaseProps {
  name: string;
  email: string;
  /** The confirmation link. */
  url: string;
  /** How long the link works. */
  validHours: number;
}

export default function VerifyEmail({ name, email, url, validHours, ...base }: VerifyEmailProps) {
  return (
    <EmailLayout
      {...base}
      preview="One tap and your account is all set."
      footer={<>You're getting this email because someone signed up for DoubleTask with {email}.</>}
    >
      <Badge emoji="📬" />
      <Title>Confirm your email</Title>
      <Paragraph>
        Hi {name}, tap the button to confirm that <b>{email}</b> is yours. That way you can always get back into your account.
      </Paragraph>
      <ActionButton href={url}>Confirm email</ActionButton>
      <Note>This link expires in {hours(validHours)}.</Note>
      <Note style={{ marginBottom: 0 }}>Didn't sign up for DoubleTask? Ignore this email and nothing happens.</Note>
      <LinkFallback href={url} />
    </EmailLayout>
  );
}

VerifyEmail.PreviewProps = {
  name: "Alex",
  email: "alex@example.com",
  url: "https://doubletask.app/verify-email?token=preview",
  validHours: 24,
  appUrl: "https://doubletask.app",
} satisfies VerifyEmailProps;
