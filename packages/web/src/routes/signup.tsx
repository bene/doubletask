import { LIMITS, type Me } from "@doubletask/shared";
import { Alert, Button, Description, FieldError, Form, Input, Label, TextField } from "@heroui/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AuthLayout } from "../components/AuthLayout";
import { UserAvatar } from "../components/UserAvatar";
import { api } from "../lib/api";
import { celebrate } from "../lib/celebrate";
import { meQuery } from "../lib/queries";

export const Route = createFileRoute("/signup")({
  validateSearch: (s: Record<string, unknown>): { code?: string } => ({
    code: typeof s.code === "string" ? s.code.toUpperCase() : undefined,
  }),
  beforeLoad: async ({ context }) => {
    if (await context.queryClient.ensureQueryData(meQuery)) throw redirect({ to: "/" });
  },
  component: Signup,
});

function Signup() {
  const { code } = Route.useSearch();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const invite = useQuery({
    queryKey: ["invite", code],
    queryFn: () => api<{ name: string; available: boolean }>(`/invite/${code}`),
    enabled: !!code,
    retry: false,
  });
  const inviter = invite.data?.available ? invite.data : null;

  return (
    <AuthLayout>
      {inviter ? (
        <div className="mb-6 flex items-center gap-3 rounded-2xl bg-buddy-soft p-4">
          <UserAvatar name={inviter.name} who="buddy" />
          <p className="text-sm">
            <b>{inviter.name}</b> wants you as their buddy. Create your account and you'll be paired right away.
          </p>
        </div>
      ) : null}
      <h2 className="text-3xl font-extrabold tracking-tight">Create your account</h2>
      <p className="mt-2 mb-8 text-muted">{inviter ? "One step and you're in." : "Next, you'll add your buddy."}</p>
      <Form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const data = Object.fromEntries(new FormData(e.currentTarget));
          setPending(true);
          setError(null);
          try {
            const me = await api<Me>("/auth/signup", {
              body: { ...data, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, inviteCode: inviter ? code : undefined },
            });
            qc.setQueryData(meQuery.queryKey, me);
            if (me.buddy) celebrate("paired");
            await navigate({ to: "/onboarding" });
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't create your account.");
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
        <TextField name="name" isRequired maxLength={LIMITS.nameMax} autoComplete="given-name">
          <Label>Your name</Label>
          <Input placeholder="Alex" />
          <FieldError />
        </TextField>
        <TextField name="email" type="email" isRequired autoComplete="email">
          <Label>Email</Label>
          <Input placeholder="you@example.com" />
          <FieldError />
        </TextField>
        <TextField
          name="password"
          type="password"
          isRequired
          minLength={LIMITS.passwordMin}
          autoComplete="new-password"
          validate={(v) => (v.length < LIMITS.passwordMin ? `At least ${LIMITS.passwordMin} characters` : null)}
        >
          <Label>Password</Label>
          <Input placeholder="••••••••" />
          <Description>At least {LIMITS.passwordMin} characters.</Description>
          <FieldError />
        </TextField>
        <Button type="submit" size="lg" fullWidth isPending={pending} className="mt-2">
          {inviter ? `Join ${inviter.name}` : "Continue"}
        </Button>
      </Form>
      <p className="mt-8 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link to="/login" search={{ code }} className="font-semibold text-accent hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
