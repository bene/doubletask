import { LIMITS, type Me } from "@doubletask/shared";
import { Alert, Button, Description, FieldError, Form, Input, Label, Spinner, TextField, toast } from "@heroui/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Link2Off } from "lucide-react";
import { useState } from "react";
import { AuthIcon, AuthLayout } from "../components/AuthLayout";
import { api } from "../lib/api";
import { postToServiceWorker } from "../lib/pwa";
import { meQuery } from "../lib/queries";

export const Route = createFileRoute("/reset-password")({
  validateSearch: (s: Record<string, unknown>): { token?: string } => ({
    token: typeof s.token === "string" ? s.token : undefined,
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const { token } = Route.useSearch();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Check the link first, so an expired one says so before anyone picks a password.
  const link = useQuery({
    queryKey: ["reset-password", token],
    queryFn: () => api<{ email: string }>(`/auth/reset-password?${new URLSearchParams({ token: token! })}`),
    enabled: !!token,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

  if (token && link.isPending) {
    return (
      <AuthLayout>
        <div className="grid place-items-center py-20">
          <Spinner size="lg" />
        </div>
      </AuthLayout>
    );
  }

  if (!link.data) {
    return (
      <AuthLayout>
        <AuthIcon icon={Link2Off} tone="danger" />
        <h2 className="text-3xl font-extrabold tracking-tight">This link doesn't work</h2>
        <p className="mt-2 mb-8 text-muted">
          {link.error?.message ?? "Part of it is missing. Try copying the whole link from the email."}
        </p>
        <Link to="/forgot-password" className="button button--primary button--lg w-full">
          Get a new link
        </Link>
      </AuthLayout>
    );
  }

  const { email } = link.data;
  return (
    <AuthLayout>
      <h2 className="text-3xl font-extrabold tracking-tight">Choose a new password</h2>
      <p className="mt-2 mb-8 text-muted">You'll be signed in right after, and signed out everywhere else.</p>
      <Form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const { password } = Object.fromEntries(new FormData(e.currentTarget));
          setPending(true);
          setError(null);
          try {
            const me = await api<Me>("/auth/reset-password", { body: { token, password } });
            // This browser may have been signed in as someone else: start from a clean slate, like signing out.
            postToServiceWorker({ type: "CLEAR_API_CACHE" });
            qc.clear();
            qc.setQueryData(meQuery.queryKey, me);
            toast.success("Password updated", { description: "You're signed in." });
            await navigate({ to: "/" });
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't save your password.");
          } finally {
            setPending(false);
          }
        }}
      >
        {error && (
          <Alert status="danger">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>{error}</Alert.Title>
            </Alert.Content>
          </Alert>
        )}
        {/* Tells password managers which account the new password belongs to. */}
        <TextField name="username" type="email" value={email} isReadOnly autoComplete="username">
          <Label>Email</Label>
          <Input />
        </TextField>
        <TextField
          name="password"
          type="password"
          isRequired
          minLength={LIMITS.passwordMin}
          autoComplete="new-password"
          autoFocus
          validate={(v) => (v.length < LIMITS.passwordMin ? `At least ${LIMITS.passwordMin} characters` : null)}
        >
          <Label>New password</Label>
          <Input placeholder="••••••••" />
          <Description>At least {LIMITS.passwordMin} characters.</Description>
          <FieldError />
        </TextField>
        <Button type="submit" size="lg" fullWidth isPending={pending} className="mt-2">
          Save and sign in
        </Button>
      </Form>
    </AuthLayout>
  );
}
