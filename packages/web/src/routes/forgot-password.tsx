import { Alert, Button, FieldError, Form, Input, Label, TextField } from "@heroui/react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { MailCheck } from "lucide-react";
import { useState } from "react";
import { AuthIcon, AuthLayout } from "../components/AuthLayout";
import { api } from "../lib/api";
import { useNow } from "../lib/hooks";

/** The server sends at most one reset email a minute. */
const RESEND_AFTER_MS = 60_000;

export const Route = createFileRoute("/forgot-password")({
  validateSearch: (s: Record<string, unknown>): { email?: string } => ({
    email: typeof s.email === "string" ? s.email : undefined,
  }),
  component: ForgotPassword,
});

function ForgotPassword() {
  const search = Route.useSearch();
  const [email, setEmail] = useState(search.email ?? "");
  const [sent, setSent] = useState<{ to: string; at: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const send = async (to: string) => {
    setPending(true);
    setError(null);
    try {
      await api("/auth/forgot-password", { body: { email: to } });
      setSent({ to, at: Date.now() });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send the link.");
    } finally {
      setPending(false);
    }
  };

  const errorAlert = error && (
    <Alert status="danger" className="mb-4">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{error}</Alert.Title>
      </Alert.Content>
    </Alert>
  );

  return (
    <AuthLayout>
      {sent ? (
        <>
          <AuthIcon icon={MailCheck} />
          <h2 className="text-3xl font-extrabold tracking-tight">Check your inbox</h2>
          <p className="mt-2 mb-8 text-muted">
            If there's an account for <b className="font-semibold text-foreground">{sent.to}</b>, we've sent it a link to choose a new
            password. The link works for an hour.
          </p>
          {errorAlert}
          <SendAgain sentAt={sent.at} isPending={pending} onPress={() => void send(sent.to)} />
        </>
      ) : (
        <>
          <h2 className="text-3xl font-extrabold tracking-tight">Forgot your password?</h2>
          <p className="mt-2 mb-8 text-muted">No worries. Enter your email and we'll send you a link to choose a new one.</p>
          <Form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void send(email.trim());
            }}
          >
            {errorAlert}
            <TextField name="email" type="email" isRequired autoComplete="email" value={email} onChange={setEmail}>
              <Label>Email</Label>
              <Input placeholder="you@example.com" />
              <FieldError />
            </TextField>
            <Button type="submit" size="lg" fullWidth isPending={pending} className="mt-2">
              Send reset link
            </Button>
          </Form>
        </>
      )}
      <p className="mt-8 text-center text-sm text-muted">
        Remembered it?{" "}
        <Link to="/login" className="font-semibold text-accent hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}

/** Another link, once the server would send one. */
function SendAgain({ sentAt, isPending, onPress }: { sentAt: number; isPending: boolean; onPress: () => void }) {
  const now = useNow(1000);
  const wait = Math.ceil((sentAt + RESEND_AFTER_MS - now) / 1000);
  return (
    <Button variant="secondary" size="lg" fullWidth isPending={isPending} isDisabled={wait > 0} onPress={onPress}>
      {wait > 0 ? `Send it again in ${wait}s` : "Send it again"}
    </Button>
  );
}
