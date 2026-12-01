import type { Me } from "@doubletask/shared";
import { Button, Card, Spinner, toast } from "@heroui/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { HeartHandshake } from "lucide-react";
import { useState } from "react";
import { AuthLayout } from "../components/AuthLayout";
import { UserAvatar } from "../components/UserAvatar";
import { api } from "../lib/api";
import { meQuery } from "../lib/queries";

export const Route = createFileRoute("/join/$code")({ component: Join });

function Join() {
  const { code } = Route.useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [pairing, setPairing] = useState(false);
  const me = useQuery(meQuery);
  const invite = useQuery({
    queryKey: ["invite", code.toUpperCase()],
    queryFn: () => api<{ name: string; available: boolean }>(`/invite/${code.toUpperCase()}`),
    retry: false,
  });

  if (invite.isPending || me.isPending) {
    return (
      <AuthLayout>
        <div className="grid place-items-center py-20">
          <Spinner size="lg" />
        </div>
      </AuthLayout>
    );
  }

  const inviter = invite.data;
  const isSelf = me.data?.inviteCode === code.toUpperCase();

  return (
    <AuthLayout>
      {!inviter ? (
        <>
          <h2 className="text-3xl font-extrabold tracking-tight">This invite doesn't work</h2>
          <p className="mt-2 mb-8 text-muted">{invite.error?.message ?? "Ask your buddy to send a fresh link."}</p>
          <Link to={me.data ? "/" : "/signup"} className="button button--primary button--lg w-full">
            {me.data ? "Go to DoubleTask" : "Create an account"}
          </Link>
        </>
      ) : isSelf ? (
        <>
          <h2 className="text-3xl font-extrabold tracking-tight">That's your own invite</h2>
          <p className="mt-2 mb-8 text-muted">Share this link with your buddy — they'll be paired with you when they open it.</p>
          <Link to="/onboarding" className="button button--primary button--lg w-full">
            Back
          </Link>
        </>
      ) : (
        <Card>
          <Card.Content className="items-center gap-4 py-8 text-center">
            <div className="flex items-center">
              <UserAvatar name={inviter.name} who="buddy" size="xl" />
              {me.data && <UserAvatar name={me.data.name} who="me" size="xl" className="-ml-4" />}
            </div>
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight">{inviter.name} invited you</h2>
              <p className="mt-1 text-muted">
                {inviter.available
                  ? "Plan your days together, work side by side and keep each other's streaks alive."
                  : `${inviter.name} already has a buddy.`}
              </p>
            </div>
            {!inviter.available ? null : !me.data ? (
              <div className="flex w-full flex-col gap-2">
                <Link to="/signup" search={{ code }} className="button button--primary button--lg w-full">
                  Create account & join
                </Link>
                <Link to="/login" search={{ code }} className="button button--ghost button--md w-full">
                  I already have an account
                </Link>
              </div>
            ) : me.data.buddy ? (
              <p className="text-sm text-muted">You're already paired with {me.data.buddy.name}. Unpair in Settings first.</p>
            ) : (
              <Button
                size="lg"
                fullWidth
                isPending={pairing}
                onPress={async () => {
                  setPairing(true);
                  try {
                    qc.setQueryData(meQuery.queryKey, await api<Me>("/buddy/pair", { body: { code } }));
                    await navigate({ to: "/onboarding" });
                  } catch (err) {
                    toast.danger(err instanceof Error ? err.message : "Couldn't pair.");
                  } finally {
                    setPairing(false);
                  }
                }}
              >
                <HeartHandshake className="size-5" /> Pair with {inviter.name}
              </Button>
            )}
          </Card.Content>
        </Card>
      )}
    </AuthLayout>
  );
}
