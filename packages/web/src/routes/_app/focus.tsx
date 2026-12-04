import type { PersonOverview, Task } from "@doubletask/shared";
import { Button, Card, Switch } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, Coffee, Maximize2, Minimize2, Pause, PartyPopper, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { CheerButton } from "../../components/BuddyTaskItem";
import { UserAvatar } from "../../components/UserAvatar";
import { formatClock, presenceLabel } from "../../lib/format";
import { useNow, useWakeLock } from "../../lib/hooks";
import { isNative, setImmersive } from "../../lib/native";
import { overviewQuery, useUpdateTask } from "../../lib/queries";

export const Route = createFileRoute("/_app/focus")({ component: Focus });

function Stopwatch({ since, who }: { since: number | null; who: "me" | "buddy" }) {
  const now = useNow(1000);
  return (
    <p
      className={`text-5xl font-extrabold tracking-tight tabular-nums sm:text-6xl ${who === "me" ? "text-foreground" : "text-foreground/80"}`}
      aria-label="Time on this task"
    >
      {formatClock(now - (since ?? now))}
    </p>
  );
}

function MyFocus({ me }: { me: PersonOverview }) {
  const update = useUpdateTask();
  const tasks = me.today.tasks;
  const current = tasks.find((t) => t.status === "doing");
  const next = tasks.filter((t) => t.status === "todo");

  if (current) {
    return (
      <div className="flex flex-col items-center gap-5 text-center">
        <p className="text-sm font-semibold tracking-wide text-accent uppercase">You're on</p>
        <h2 className="max-w-md text-2xl font-extrabold text-balance sm:text-3xl">{current.title}</h2>
        <Stopwatch since={current.startedAt} who="me" />
        <div className="flex gap-2">
          <Button size="lg" onPress={() => update.mutate({ id: current.id, status: "done" })}>
            <Check className="size-5" /> Done
          </Button>
          <Button size="lg" variant="secondary" onPress={() => update.mutate({ id: current.id, status: "todo" })}>
            <Pause className="size-5" /> Pause
          </Button>
        </div>
      </div>
    );
  }
  if (tasks.length > 0 && next.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <PartyPopper className="size-12 text-accent" aria-hidden />
        <h2 className="text-2xl font-extrabold">All done for today</h2>
        <p className="text-muted">Stick around and keep your buddy company — it helps more than you think.</p>
      </div>
    );
  }
  return (
    <div className="flex w-full flex-col items-center gap-4 text-center">
      <p className="text-sm font-semibold tracking-wide text-muted uppercase">Pick what's next</p>
      {next.length === 0 ? (
        <p className="text-muted">
          No tasks today. <Link to="/plan" className="font-semibold text-accent hover:underline">Plan tomorrow</Link>
        </p>
      ) : (
        <ul className="w-full max-w-sm space-y-2">
          {next.slice(0, 5).map((t: Task) => (
            <li key={t.id}>
              <Button fullWidth variant="secondary" className="h-auto justify-start py-3 text-left" onPress={() => update.mutate({ id: t.id, status: "doing" })}>
                <Play className="size-4 shrink-0 text-accent" />
                <span className="truncate">{t.title}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function BuddyPresence({ buddy }: { buddy: PersonOverview }) {
  const now = useNow(15_000);
  if (!buddy.online && buddy.lastSeenAt === null) return <p className="text-sm text-muted">Not in the app right now</p>;
  const label = presenceLabel(buddy, now);
  return <p className="text-sm text-muted">{label[0].toUpperCase() + label.slice(1)}</p>;
}

function BuddyFocus({ buddy }: { buddy: PersonOverview }) {
  const name = buddy.user.name;
  const current = buddy.today.tasks.find((t) => t.status === "doing");
  const left = buddy.today.tasks.filter((t) => t.status !== "done").length;
  return (
    <div className="flex flex-col items-center gap-4 text-center" aria-live="polite">
      <UserAvatar name={buddy.user.name} who="buddy" size="xl" online={buddy.online} className={current ? "animate-doing rounded-full" : ""} />
      {current ? (
        <>
          <p className="text-sm font-semibold tracking-wide text-muted uppercase">{name} is on</p>
          <h2 className="max-w-md text-xl font-bold text-balance">{current.title}</h2>
          <Stopwatch since={current.startedAt} who="buddy" />
        </>
      ) : (
        <>
          <p className="flex items-center gap-2 text-lg font-semibold">
            <Coffee className="size-5 text-muted" aria-hidden />
            {left === 0 && buddy.today.tasks.length ? `${name} is done for today` : `${name} is taking a break`}
          </p>
          <BuddyPresence buddy={buddy} />
        </>
      )}
      <CheerButton size="md" label={`Cheer ${name} on`} taskId={current?.id} />
    </div>
  );
}

function Focus() {
  const { data } = useQuery(overviewQuery);
  const [keepAwake, setKeepAwake] = useState(true);
  // The apps hide the system bars instead: WKWebView has no Fullscreen API on iPhone.
  const [fullscreen, setFullscreen] = useState(!isNative && !!document.fullscreenElement);
  const working = !!data?.me.today.tasks.some((t) => t.status === "doing");
  const wake = useWakeLock(keepAwake && working);
  const current = data?.me.today.tasks.find((t) => t.status === "doing");
  const now = useNow(current ? 1000 : 60_000);

  useEffect(() => {
    if (!isNative || !fullscreen) return;
    setImmersive(true);
    return () => setImmersive(false);
  }, [fullscreen]);

  useEffect(() => {
    if (isNative) return;
    const onChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // The tab title doubles as a timer when the app is in the background.
  useEffect(() => {
    if (!current?.startedAt) return;
    document.title = `${formatClock(now - current.startedAt)} · ${current.title}`;
  }, [now, current]);

  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-muted">Focus room</p>
          <h1 className="text-[28px] leading-tight font-extrabold tracking-tight">
            Working alongside {data.buddy ? data.buddy.user.name : "your buddy"}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          {wake.supported && (
            <Switch isSelected={keepAwake} onChange={setKeepAwake} size="sm">
              <Switch.Content className="gap-2 text-sm text-muted">
                <Switch.Control>
                  <Switch.Thumb />
                </Switch.Control>
                Keep screen awake
              </Switch.Content>
            </Switch>
          )}
          {(isNative || document.fullscreenEnabled) && (
            <Button
              isIconOnly
              variant="ghost"
              aria-label={fullscreen ? "Exit full screen" : "Full screen"}
              onPress={() =>
                isNative
                  ? setFullscreen(!fullscreen)
                  : fullscreen
                    ? document.exitFullscreen()
                    : document.documentElement.requestFullscreen()
              }
            >
              {fullscreen ? <Minimize2 className="size-5" /> : <Maximize2 className="size-5" />}
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="min-h-80 justify-center bg-gradient-to-br from-accent-soft to-surface">
          <Card.Content className="items-center py-10">
            <MyFocus me={data.me} />
          </Card.Content>
        </Card>
        {data.buddy && (
          <Card className="min-h-80 justify-center bg-gradient-to-br from-buddy-soft to-surface">
            <Card.Content className="items-center py-10">
              <BuddyFocus buddy={data.buddy} />
            </Card.Content>
          </Card>
        )}
      </div>
      <p className="text-center text-sm text-muted">
        Body doubling: just knowing someone is working with you makes starting easier. Leave this open while you work.
      </p>
    </div>
  );
}
