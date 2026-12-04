import type { Me } from "@doubletask/shared";
import { Alert, Button, FieldError, Form, Input, Label, TextField } from "@heroui/react";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AuthLayout } from "../components/AuthLayout";
import { api } from "../lib/api";
import { meQuery } from "../lib/queries";

interface LoginSearch {
  redirect?: string;
  code?: string;
}

export const Route = createFileRoute("/login")({
  validateSearch: (s: Record<string, unknown>): LoginSearch => ({
    redirect: typeof s.redirect === "string" && s.redirect.startsWith("/") ? s.redirect : undefined,
    code: typeof s.code === "string" ? s.code : undefined,
  }),
  beforeLoad: async ({ context }) => {
    if (await context.queryClient.ensureQueryData(meQuery)) throw redirect({ to: "/" });
  },
  component: Login,
});

function Login() {
  const { redirect: to, code } = Route.useSearch();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <AuthLayout>
      <h2 className="text-3xl font-extrabold tracking-tight">Welcome back</h2>
      <p className="mt-2 mb-8 text-muted">Your buddy's been busy. Let's catch up.</p>
      <Form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const data = Object.fromEntries(new FormData(e.currentTarget));
          setPending(true);
          setError(null);
          try {
            const me = await api<Me>("/auth/login", { body: data });
            qc.setQueryData(meQuery.queryKey, me);
            if (code && !me.buddy) await navigate({ to: "/join/$code", params: { code } });
            else await navigate({ href: to ?? "/" });
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't sign in.");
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
        <TextField name="email" type="email" isRequired autoComplete="email" value={email} onChange={setEmail}>
          <Label>Email</Label>
          <Input placeholder="you@example.com" />
          <FieldError />
        </TextField>
        <TextField name="password" type="password" isRequired autoComplete="current-password">
          <Label>Password</Label>
          <Input placeholder="••••••••" />
          <FieldError />
        </TextField>
        <Link
          to="/forgot-password"
          search={{ email: email.trim() || undefined }}
          className="-mt-1 self-end text-sm font-semibold text-accent hover:underline"
        >
          Forgot password?
        </Link>
        <Button type="submit" size="lg" fullWidth isPending={pending} className="mt-2">
          Sign in
        </Button>
      </Form>
      <p className="mt-8 text-center text-sm text-muted">
        New here?{" "}
        <Link to="/signup" search={{ code }} className="font-semibold text-accent hover:underline">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}
