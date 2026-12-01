import type { PersonOverview } from "@doubletask/shared";
import { Card } from "@heroui/react";
import { Coffee, PartyPopper, Sparkles } from "lucide-react";
import { firstName, formatDuration } from "../lib/format";
import { useNow } from "../lib/hooks";
import { CheerButton } from "./BuddyTaskItem";
import { ProgressRing } from "./ProgressRing";
import { StreakFlame } from "./StreakFlame";
import { UserAvatar } from "./UserAvatar";

/**
 * The heart of body doubling: what is my buddy doing *right now*?
 */
export function BuddyLiveCard({ buddy, onOpen }: { buddy: PersonOverview; onOpen?: () => void }) {
  const now = useNow(15_000);
  const name = firstName(buddy.user.name);
  const tasks = buddy.today.tasks;
  const done = tasks.filter((t) => t.status === "done").length;
  const current = tasks.find((t) => t.status === "doing");

  let status: React.ReactNode;
  if (current) {
    status = (
      <>
        <p className="text-xs font-semibold tracking-wide text-muted uppercase">Working on</p>
        <p className="truncate font-semibold">{current.title}</p>
        <p className="text-sm text-muted tabular-nums">for {formatDuration(now - (current.startedAt ?? now))}</p>
      </>
    );
  } else if (tasks.length === 0) {
    status = (
      <p className="flex items-center gap-1.5 text-sm text-muted">
        <Sparkles className="size-4" aria-hidden /> No plan for today
      </p>
    );
  } else if (done === tasks.length) {
    status = (
      <p className="flex items-center gap-1.5 font-semibold">
        <PartyPopper className="size-4 text-buddy" aria-hidden /> Finished everything today!
      </p>
    );
  } else {
    status = (
      <p className="flex items-center gap-1.5 text-sm text-muted">
        <Coffee className="size-4" aria-hidden /> Taking a break · {tasks.length - done} to go
      </p>
    );
  }

  return (
    <Card
      className="relative overflow-hidden"
      style={{ "--pulse-color": "var(--buddy)" } as React.CSSProperties}
    >
      {current && <div className="absolute inset-x-0 top-0 h-1 animate-pulse bg-buddy" aria-hidden />}
      <Card.Content className="flex flex-row items-center gap-4">
        <button
          type="button"
          onClick={onOpen}
          className="outline-none focus-visible:focus-ring flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl text-left"
          title={`See ${name}'s tasks`}
        >
          <UserAvatar name={buddy.user.name} who="buddy" size="lg" online={buddy.online} className={current ? "animate-doing rounded-full" : ""} />
          <div className="min-w-0 flex-1" aria-live="polite">
            <div className="mb-0.5 flex items-center gap-2">
              <span className="font-bold">{name}</span>
              <span className="text-xs text-muted">{buddy.online ? "online now" : "away"}</span>
            </div>
            {status}
          </div>
        </button>
        <div className="flex shrink-0 items-center gap-3">
          <div className="hidden flex-col items-end gap-1.5 sm:flex">
            <StreakFlame streak={buddy.streak} name={name} size="sm" />
            <CheerButton label={`Cheer ${name} on`} taskId={current?.id} />
          </div>
          <ProgressRing value={done} max={tasks.length} who="buddy" size={60} label={`${name}: ${done} of ${tasks.length} done`}>
            <span className="text-sm font-bold tabular-nums">
              {done}
              <span className="text-muted">/{tasks.length}</span>
            </span>
          </ProgressRing>
        </div>
      </Card.Content>
    </Card>
  );
}
