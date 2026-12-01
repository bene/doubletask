import { PLAN_DEADLINE_HOUR, type PersonOverview, type Task } from "@doubletask/shared";
import { Alert, Button, Card, ProgressBar } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { BellRing, GripVertical, Lock, Share2, Sparkles } from "lucide-react";
import { useState } from "react";
import { AddTaskInput } from "../../components/AddTaskInput";
import { BuddyTaskItem } from "../../components/BuddyTaskItem";
import { PageHeader } from "../../components/PageHeader";
import { TaskItem } from "../../components/TaskItem";
import { TaskSkeleton } from "../../components/TaskSkeleton";
import { UserAvatar } from "../../components/UserAvatar";
import { firstName, formatCountdown, formatLongDate, formatTime, plural } from "../../lib/format";
import { useNow } from "../../lib/hooks";
import { overviewQuery, useNudge, useReorderTasks } from "../../lib/queries";

export const Route = createFileRoute("/_app/plan")({
  validateSearch: (search: Record<string, unknown>): { draft?: string } => ({
    draft: typeof search.draft === "string" && search.draft ? search.draft.slice(0, 140) : undefined,
  }),
  component: Plan,
});

/** The bar fills over the day, from midnight until the 10 PM lock. */
const PLANNING_WINDOW = PLAN_DEADLINE_HOUR * 3600_000;

function Deadline({ lockAt, editable, count }: { lockAt: number; editable: boolean; count: number }) {
  const now = useNow(15_000);
  const left = lockAt - now;
  if (!editable) {
    return (
      <Alert status="default">
        <Alert.Indicator>
          <Lock className="size-5" />
        </Alert.Indicator>
        <Alert.Content>
          <Alert.Title>Plan locked at {PLAN_DEADLINE_HOUR - 12} PM</Alert.Title>
          <Alert.Description>
            {count > 0
              ? `${plural(count, "task")} locked in. Planned tasks can't be removed anymore — you've got this.`
              : "Nothing was planned in time, so this day can't extend your streak. Extras are still welcome."}
          </Alert.Description>
        </Alert.Content>
      </Alert>
    );
  }
  const urgent = left < 3600_000;
  const progress = Math.min(100, Math.max(0, 100 - (left / PLANNING_WINDOW) * 100));
  return (
    <Card variant="secondary">
      <Card.Content className="gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-semibold">
            Locks in <span className={`tabular-nums ${urgent ? "text-danger" : "text-accent"}`}>{formatCountdown(left)}</span>
          </p>
          <p className="text-sm text-muted">at {formatTime(lockAt)}</p>
        </div>
        <ProgressBar value={progress} size="sm" color={urgent ? "danger" : "accent"} aria-label="Time until the plan locks">
          <ProgressBar.Track>
            <ProgressBar.Fill />
          </ProgressBar.Track>
        </ProgressBar>
        <p className="text-sm text-muted">
          Add everything you want to get done. At 10 PM the plan locks — finish all planned tasks to grow your streak.
        </p>
      </Card.Content>
    </Card>
  );
}

function MyPlan({ me, draft }: { me: PersonOverview; draft?: string }) {
  const { tasks, date, editable } = me.tomorrow;
  const reorder = useReorderTasks();
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  const move = (list: Task[], from: number, to: number) => {
    const ids = list.map((t) => t.id);
    const [id] = ids.splice(from, 1);
    ids.splice(to, 0, id!);
    reorder.mutate({ date, ids });
  };

  return (
    <Card>
      <Card.Header>
        <Card.Title className="text-lg">Your plan</Card.Title>
        <Card.Description>
          {tasks.length ? `${plural(tasks.length, "task")} · drag to set the order you'll tackle them` : "Start with the most important thing."}
        </Card.Description>
      </Card.Header>
      <Card.Content className="gap-3">
        <AddTaskInput
          key={draft}
          date={date}
          initialValue={draft}
          autoFocus={!!draft || window.matchMedia("(pointer: fine)").matches}
          placeholder={editable ? "What will you do tomorrow?" : "Add an extra task for tomorrow…"}
        />
        {tasks.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border px-5 py-8 text-center">
            <Sparkles className="size-7 text-accent" aria-hidden />
            <p className="font-semibold">A fresh page</p>
            <p className="max-w-72 text-sm text-muted">
              Tip: share a link or text from any app to DoubleTask and it lands right here.
            </p>
          </div>
        ) : (
          <ul className="-mx-3 space-y-0.5" onDragEnd={() => (setDragId(null), setOverId(null))}>
            {tasks.map((task, i) => (
              <TaskItem
                key={task.id}
                task={task}
                mode="plan"
                canEdit={editable || task.late}
                onMove={{
                  up: i > 0 ? () => move(tasks, i, i - 1) : undefined,
                  down: i < tasks.length - 1 ? () => move(tasks, i, i + 1) : undefined,
                }}
                dragHandle={
                  <GripVertical className="-mr-1 size-4 shrink-0 cursor-grab text-muted opacity-40 group-hover:opacity-100" aria-hidden />
                }
                liProps={{
                  draggable: true,
                  onDragStart: (e) => {
                    setDragId(task.id);
                    e.dataTransfer.effectAllowed = "move";
                  },
                  onDragOver: (e) => {
                    if (!dragId) return;
                    e.preventDefault();
                    setOverId(task.id);
                  },
                  onDrop: (e) => {
                    e.preventDefault();
                    const from = tasks.findIndex((t) => t.id === dragId);
                    if (from >= 0 && from !== i) move(tasks, from, i);
                    setDragId(null);
                    setOverId(null);
                  },
                  className: `${dragId === task.id ? "opacity-40" : ""} ${overId === task.id && dragId !== task.id ? "ring-2 ring-accent" : ""}`,
                }}
              />
            ))}
          </ul>
        )}
      </Card.Content>
    </Card>
  );
}

function BuddyPlan({ buddy }: { buddy: PersonOverview }) {
  const nudge = useNudge();
  const name = firstName(buddy.user.name);
  const { tasks, editable, lockAt } = buddy.tomorrow;
  return (
    <Card>
      <Card.Header className="flex flex-row items-center gap-3">
        <UserAvatar name={buddy.user.name} who="buddy" size="sm" online={buddy.online} />
        <div className="min-w-0">
          <Card.Title className="text-lg">{name}'s plan</Card.Title>
          <Card.Description>
            {tasks.length
              ? `${plural(tasks.length, "task")} ${editable ? "so far" : "locked in"}`
              : editable
                ? `Locks at ${formatTime(lockAt)} your time`
                : "Locked"}
          </Card.Description>
        </div>
      </Card.Header>
      <Card.Content>
        {tasks.length > 0 ? (
          <ul className="-mx-3 space-y-0.5">
            {tasks.map((task) => (
              <BuddyTaskItem key={task.id} task={task} buddyName={name} interactive={false} />
            ))}
          </ul>
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border px-5 py-6 text-center">
            <p className="text-sm text-muted">{name} hasn't planned tomorrow yet.</p>
            {editable && (
              <Button variant="secondary" size="sm" isPending={nudge.isPending} onPress={() => nudge.mutate()}>
                <BellRing className="size-4" /> Nudge {name}
              </Button>
            )}
          </div>
        )}
      </Card.Content>
    </Card>
  );
}

function Plan() {
  const { data } = useQuery(overviewQuery);
  const { draft } = Route.useSearch();

  if (!data) {
    return (
      <>
        <PageHeader eyebrow="Plan tomorrow" title="Loading…" />
        <TaskSkeleton />
      </>
    );
  }
  const { me, buddy } = data;
  return (
    <div className="space-y-4">
      <PageHeader eyebrow="Plan tomorrow" title={formatLongDate(me.tomorrow.date)} />
      {draft && (
        <Alert status="accent">
          <Alert.Indicator>
            <Share2 className="size-5" />
          </Alert.Indicator>
          <Alert.Content>
            <Alert.Title>Shared to DoubleTask</Alert.Title>
            <Alert.Description>Edit it if you like, then press Enter to add it to your plan.</Alert.Description>
          </Alert.Content>
        </Alert>
      )}
      <Deadline lockAt={me.tomorrow.lockAt} editable={me.tomorrow.editable} count={me.tomorrow.tasks.filter((t) => !t.late).length} />
      <div className="grid items-start gap-4 lg:grid-cols-[3fr_2fr]">
        <MyPlan me={me} draft={draft} />
        {buddy && <BuddyPlan buddy={buddy} />}
      </div>
    </div>
  );
}
