import { Button, Spinner } from "@heroui/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Link2Off, MailCheck } from "lucide-react";
import { AuthIcon, AuthLayout } from "../components/AuthLayout";
import { api } from "../lib/api";
import { meQuery, useResendVerification } from "../lib/queries";

export const Route = createFileRoute("/verify-email")({
  validateSearch: (s: Record<string, unknown>): { token?: string } => ({
    token: typeof s.token === "string" ? s.token : undefined,
  }),
  component: VerifyEmail,
});

function VerifyEmail() {
  const { token } = Route.useSearch();
  const qc = useQueryClient();
  const me = useQuery(meQuery);
  const resend = useResendVerification();
  // Confirming is safe to repeat (the link keeps working until it expires), so it can run as a query.
  const verify = useQuery({
    queryKey: ["verify-email", token],
    queryFn: async () => {
      const result = await api<{ email: string }>("/auth/verify-email", { body: { token } });
      void qc.invalidateQueries({ queryKey: meQuery.queryKey });
      return result;
    },
    enabled: !!token,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

  if ((token && verify.isPending) || me.isPending) {
    return (
      <AuthLayout>
        <div className="grid place-items-center gap-4 py-20 text-muted">
          <Spinner size="lg" />
          Confirming your email…
        </div>
      </AuthLayout>
    );
  }

  const signedIn = !!me.data;
  const continueLink = (
    <Link to={signedIn ? "/" : "/login"} className="button button--primary button--lg w-full">
      {signedIn ? "Continue to DoubleTask" : "Sign in"}
    </Link>
  );

  // An older link that expired is no problem if the address got confirmed some other way.
  if (verify.data || me.data?.emailVerified) {
    return (
      <AuthLayout>
        <AuthIcon icon={MailCheck} />
        <h2 className="text-3xl font-extrabold tracking-tight">Email confirmed</h2>
        <p className="mt-2 mb-8 text-muted">
          Thanks! <b className="font-semibold text-foreground">{verify.data?.email ?? me.data?.email}</b> is confirmed, so you can always
          get back into your account.
        </p>
        {continueLink}
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <AuthIcon icon={Link2Off} tone="danger" />
      <h2 className="text-3xl font-extrabold tracking-tight">This link doesn't work</h2>
      <p className="mt-2 mb-8 text-muted">
        {verify.error?.message ?? "Part of it is missing. Try copying the whole link from the email."}{" "}
        {signedIn ? "We can send you a new one." : "Sign in and we'll offer to send you a new one."}
      </p>
      {signedIn ? (
        <div className="flex flex-col gap-2">
          <Button size="lg" fullWidth isPending={resend.isPending} onPress={() => resend.mutate()}>
            Send a new link
          </Button>
          <Link to="/" className="button button--ghost button--md w-full">
            Not now
          </Link>
        </div>
      ) : (
        continueLink
      )}
    </AuthLayout>
  );
}
