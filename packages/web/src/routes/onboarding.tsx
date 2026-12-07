import type { Me } from "@doubletask/shared";
import { Button, Card, InputOTP, REGEXP_ONLY_DIGITS_AND_CHARS, Spinner, toast } from "@heroui/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { ArrowRight, BellRing, Check, Copy, LogOut, Share2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AuthLayout } from "../components/AuthLayout";
import { DeleteAccountButton } from "../components/DeleteAccount";
import { InstallCard } from "../components/PwaPrompts";
import { QrCode } from "../components/QrCode";
import { UserAvatar } from "../components/UserAvatar";
import { api } from "../lib/api";
import { celebrate } from "../lib/celebrate";
import { enablePush, getPushState, shareOrCopy, type PushState } from "../lib/pwa";
import { meQuery, signOut } from "../lib/queries";

export const Route = createFileRoute("/onboarding")({
  beforeLoad: async ({ context }) => {
    if (!(await context.queryClient.ensureQueryData(meQuery))) throw redirect({ to: "/signup" });
  },
  component: Onboarding,
});

function Steps({ step }: { step: 1 | 2 }) {
  return (
    <ol className="mb-8 flex items-center gap-2 text-xs font-semibold" aria-label="Setup progress">
      {["Add your buddy", "Stay in sync"].map((label, i) => {
        const n = i + 1;
        const state = n < step ? "done" : n === step ? "current" : "todo";
        return (
          <li key={label} className="flex items-center gap-2" aria-current={state === "current" ? "step" : undefined}>
            {i > 0 && <span className="h-px w-6 bg-border" aria-hidden />}
            <span
              className={`grid size-6 place-items-center rounded-full ${
                state === "todo" ? "bg-default text-muted" : "bg-accent text-accent-foreground"
              }`}
            >
              {state === "done" ? <Check className="size-3.5" strokeWidth={3} /> : n}
            </span>
            <span className={state === "todo" ? "text-muted" : ""}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function AddBuddy({ me }: { me: Me }) {
  const qc = useQueryClient();
  const [code, setCode] = useState("");
  const [pairing, setPairing] = useState(false);
  const [copied, setCopied] = useState(false);
  const link = `${location.origin}/join/${me.inviteCode}`;

  const pair = async (value: string) => {
    setPairing(true);
    try {
      const next = await api<Me>("/buddy/pair", { body: { code: value } });
      qc.setQueryData(meQuery.queryKey, next);
    } catch (err) {
      toast.danger(err instanceof Error ? err.message : "Couldn't pair.");
      setCode("");
    } finally {
      setPairing(false);
    }
  };

  const share = async () => {
    const result = await shareOrCopy({
      title: "Be my DoubleTask buddy",
      text: `${me.name} wants to plan and get things done together with you on DoubleTask.`,
      url: link,
    });
    if (result === "copied") {
      setCopied(true);
      toast.success("Invite link copied");
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <>
      <Steps step={1} />
      <h2 className="text-3xl font-extrabold tracking-tight">Add your buddy</h2>
      <p className="mt-2 mb-6 text-muted">
        DoubleTask works in pairs: you both plan tomorrow by 10 PM and see each other's progress. Who's your accountability partner?
      </p>

      <Card className="mb-4">
        <Card.Header>
          <Card.Title>Invite them</Card.Title>
          <Card.Description>They'll be paired with you as soon as they sign up.</Card.Description>
        </Card.Header>
        <Card.Content className="gap-4">
          <div className="flex items-center gap-4">
            <div className="rounded-xl bg-white p-1.5 shadow-surface">
              <QrCode value={link} className="size-28" label="QR code with your invite link" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-wide text-muted uppercase">Your code</p>
              <p className="font-mono text-3xl font-bold tracking-[0.2em] select-text">{me.inviteCode}</p>
              <p className="mt-1 text-xs text-muted">Scan in person, or share the link.</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button className="flex-1" onPress={() => void share()}>
              <Share2 className="size-4" /> Share invite
            </Button>
            <Button
              isIconOnly
              variant="secondary"
              aria-label="Copy invite link"
              onPress={async () => {
                await navigator.clipboard.writeText(link);
                setCopied(true);
                toast.success("Invite link copied");
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
            </Button>
          </div>
          <p className="flex items-center gap-2 text-sm text-muted" role="status">
            <Spinner size="sm" color="current" /> Waiting for your buddy to join…
          </p>
        </Card.Content>
      </Card>

      <Card>
        <Card.Header>
          <Card.Title>Got their code?</Card.Title>
          <Card.Description>If your buddy already has an account, enter their 6-character code.</Card.Description>
        </Card.Header>
        <Card.Content>
          <InputOTP
            maxLength={6}
            value={code}
            onChange={(v) => setCode(v.toUpperCase())}
            onComplete={(v) => void pair(v.toUpperCase())}
            pattern={REGEXP_ONLY_DIGITS_AND_CHARS}
            isDisabled={pairing}
            aria-label="Buddy's invite code"
            inputMode="text"
            pasteTransformer={(text) => text.replace(/[^a-z0-9]/gi, "").toUpperCase()}
          >
            <InputOTP.Group>
              {[0, 1, 2].map((i) => (
                <InputOTP.Slot key={i} index={i} />
              ))}
            </InputOTP.Group>
            <InputOTP.Separator />
            <InputOTP.Group>
              {[3, 4, 5].map((i) => (
                <InputOTP.Slot key={i} index={i} />
              ))}
            </InputOTP.Group>
          </InputOTP>
        </Card.Content>
      </Card>
    </>
  );
}

function StayInSync({ me }: { me: Me }) {
  const navigate = useNavigate();
  const [push, setPush] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => void getPushState().then(setPush), []);
  const buddy = me.buddy!.name;

  return (
    <>
      <Steps step={2} />
      <div className="mb-6 flex items-center">
        <UserAvatar name={me.name} who="me" size="lg" />
        <UserAvatar name={me.buddy!.name} who="buddy" size="lg" className="-ml-3" />
      </div>
      <h2 className="text-3xl font-extrabold tracking-tight">You're paired with {buddy}!</h2>
      <p className="mt-2 mb-6 text-muted">
        When {buddy} starts or finishes a task, you'll know — that little nudge is what makes body doubling work.
      </p>
      <div className="space-y-4">
        {push !== "subscribed" && push !== "unsupported" && push !== "needs-install" && (
          <Card>
            <Card.Content className="flex-row items-center gap-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
                <BellRing className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">Turn on notifications</p>
                <p className="text-sm text-muted">{push === "denied" ? "Blocked — enable them in your browser settings." : "Starts, finishes, cheers & reminders."}</p>
              </div>
              {push !== "denied" && (
                <Button
                  size="sm"
                  isPending={busy}
                  onPress={async () => {
                    setBusy(true);
                    try {
                      setPush(await enablePush());
                    } catch (err) {
                      toast.danger(err instanceof Error ? err.message : "Couldn't enable notifications.");
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Enable
                </Button>
              )}
            </Card.Content>
          </Card>
        )}
        {push === "subscribed" && (
          <p className="flex items-center gap-2 font-semibold text-success">
            <Check className="size-5" /> Notifications are on
          </p>
        )}
        <InstallCard compact />
        <Button size="lg" fullWidth onPress={() => void navigate({ to: "/" })}>
          Let's go <ArrowRight className="size-4" />
        </Button>
      </div>
    </>
  );
}

function Onboarding() {
  const { data: me } = useQuery(meQuery);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const hadBuddy = useRef(!!me?.buddy);

  // Celebrate the moment the pairing happens (either side).
  useEffect(() => {
    if (me?.buddy && !hadBuddy.current) {
      hadBuddy.current = true;
      celebrate("paired");
    }
  }, [me?.buddy]);

  if (!me) return null;
  return (
    <AuthLayout>
      {me.buddy ? <StayInSync me={me} /> : <AddBuddy me={me} />}
      {!me.buddy && (
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="text-muted"
            onPress={async () => {
              await signOut(qc);
              void navigate({ to: "/login" });
            }}
          >
            <LogOut className="size-4" /> Sign out
          </Button>
          <DeleteAccountButton me={me} size="sm" />
        </div>
      )}
    </AuthLayout>
  );
}
