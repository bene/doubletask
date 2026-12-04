import type { PersonOverview } from "@doubletask/shared";
import { Alert, Button, Card, Tabs, useMediaQuery } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { CalendarClock, CalendarPlus, Plus, Timer } from "lucide-react";
import { useState } from "react";
import { AddTaskInput } from "../../components/AddTaskInput";
import { BuddyLiveCard } from "../../components/BuddyLiveCard";
import { BuddyTaskItem } from "../../components/BuddyTaskItem";
import { PageHeader } from "../../components/PageHeader";
import { ProgressRing } from "../../components/ProgressRing";
import { InstallCard } from "../../components/PwaPrompts";
import { TaskItem } from "../../components/TaskItem";
import { TaskSkeleton } from "../../components/TaskSkeleton";
import { firstName, formatCountdown, formatLongDate, greeting } from "../../lib/format";
import { useNow } from "../../lib/hooks";
import { overviewQuery } from "../../lib/queries";

export const Route = createFileRoute("/_app/")({
  validateSearch: (search: Record<string, unknown>): { view?: "me" | "buddy" } => ({
    view: search.view === "buddy" ? "buddy" : undefined,
  }),
  component: Today,
});

function coachLine(me: PersonOverview) {
  const planned = me.today.tasks.filter((t) => !t.late);
  const left = planned.filter((t) => t.status !== "done").length;
  const { current, todayComplete, atRisk } = me.streak;
  if (planned.length === 0) return "Nothing planned — extras don't count toward your streak.";
  if (left === 0) {
    // Derived from the tasks so it's right even before the server confirms (e.g. offline).
    const streak = todayComplete ? current : current + 1;
    return streak > 1 ? `Perfect day! You're on a ${streak}-day streak 🔥` : "Perfect day! Your streak has begun 🔥";
  }
  if (atRisk) return `${left} to go to keep your ${current}-day streak alive.`;
  return `${left} to go — finish them all to start a streak.`;
}

function MyTasks({ me }: { me: PersonOverview }) {
  const [addingExtra, setAddingExtra] = useState(false);
  const { tasks, editable, date } = me.today;
  const done = tasks.filter((t) => t.status === "done").length;

  return (
    <Card className="h-full">
      <Card.Header className="flex flex-row items-center gap-4">
        <ProgressRing value={done} max={tasks.length} who="me" size={56} stroke={5} label={`You: ${done} of ${tasks.length} done`}>
          <span className="text-sm font-bold tabular-nums">
            {done}
            <span className="text-muted">/{tasks.length}</span>
          </span>
        </ProgressRing>
        <div className="min-w-0">
          <Card.Title className="text-lg">Your tasks</Card.Title>
          <Card.Description>{coachLine(me)}</Card.Description>
        </div>
      </Card.Header>
      <Card.Content className="gap-2">
        {tasks.length === 0 ? (
          editable ? (
            <div className="rounded-2xl border border-dashed border-border p-5 text-center">
              <p className="font-semibold">Welcome aboard! Let's plan today</p>
              <p className="mt-1 text-sm text-muted">
                Since you just joined, today is open for planning. From now on, plans lock at 10 PM the night before.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-border p-5 text-center">
              <CalendarClock className="mx-auto mb-2 size-7 text-muted" aria-hidden />
              <p className="font-semibold">No plan for today</p>
              <p className="mx-auto mt-1 max-w-80 text-sm text-muted">
                Plans lock at 10 PM the night before. Plan tomorrow now so your streak can start — and add extras below if you like.
              </p>
              <Link to="/plan" className="button button--primary button--sm mt-4">
                <CalendarPlus className="size-4" /> Plan tomorrow
              </Link>
            </div>
          )
        ) : (
          <ul className="-mx-3 space-y-0.5">
            {tasks.map((task) => (
              <TaskItem key={task.id} task={task} mode="today" canEdit={editable || task.late || !!task.carriedFrom} />
            ))}
          </ul>
        )}

        {editable ? (
          <AddTaskInput date={date} placeholder="Add a task for today…" />
        ) : addingExtra ? (
          <div className="space-y-1.5">
            <AddTaskInput date={date} placeholder="Add an extra task…" autoFocus />
            <p className="px-1 text-xs text-muted">Extras are added after the deadline, so they don't count toward your streak.</p>
          </div>
        ) : (
          <Button variant="ghost" size="sm" className="self-start text-muted" onPress={() => setAddingExtra(true)}>
            <Plus className="size-4" /> Add an extra task
          </Button>
        )}
      </Card.Content>
    </Card>
  );
}

function BuddyTasks({ buddy }: { buddy: PersonOverview }) {
  const name = firstName(buddy.user.name);
  const { tasks } = buddy.today;
  return (
    <Card className="h-full">
      <Card.Header>
        <Card.Title className="text-lg">{name}'s tasks</Card.Title>
        <Card.Description>
          {tasks.length === 0
            ? `${name} has nothing planned today.`
            : `${tasks.filter((t) => t.status === "done").length} of ${tasks.length} done · cheer them on as they go`}
        </Card.Description>
      </Card.Header>
      <Card.Content>
        {tasks.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border p-5 text-center text-sm text-muted">
            Nothing here today. Maybe help {name} plan tomorrow?
          </p>
        ) : (
          <ul className="-mx-3 space-y-0.5">
            {tasks.map((task) => (
              <BuddyTaskItem key={task.id} task={task} buddyName={name} interactive />
            ))}
          </ul>
        )}
      </Card.Content>
    </Card>
  );
}

/** Evening nudge to plan tomorrow while it's still possible. */
function PlanReminder({ me }: { me: PersonOverview }) {
  const now = useNow(30_000);
  const { tomorrow } = me;
  const left = tomorrow.lockAt - now;
  if (!tomorrow.editable || tomorrow.tasks.length > 0 || left > 5 * 3600_000 || left <= 0) return null;
  return (
    <Alert status={left < 3600_000 ? "danger" : "warning"}>
      <Alert.Indicator>
        <CalendarClock className="size-5" />
      </Alert.Indicator>
      <Alert.Content>
        <Alert.Title>Tomorrow isn't planned yet — locks in {formatCountdown(left)}</Alert.Title>
        <Alert.Description>Add your tasks before 10 PM so your buddy knows what you're up to.</Alert.Description>
      </Alert.Content>
      <Link to="/plan" className="button button--primary button--sm shrink-0 self-center">
        Plan now
      </Link>
    </Alert>
  );
}

function Today() {
  const { data, isPending } = useQuery(overviewQuery);
  const { view } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const desktop = useMediaQuery("(min-width: 1024px)");
  const hour = new Date(useNow(60_000)).getHours();

  if (isPending || !data) {
    return (
      <>
        <PageHeader eyebrow="Today" title={greeting(hour)} />
        <Card>
          <Card.Content>
            <TaskSkeleton />
          </Card.Content>
        </Card>
      </>
    );
  }

  const { me, buddy } = data;
  const tab = view ?? "me";

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={formatLongDate(me.today.date)}
        title={`${greeting(hour)}, ${firstName(me.user.name)}`}
        actions={
          <Link to="/focus" className="button button--secondary button--md hidden sm:inline-flex">
            <Timer className="size-4" /> Focus room
          </Link>
        }
      />

      <InstallCard />
      <PlanReminder me={me} />
      {buddy && <BuddyLiveCard buddy={buddy} onOpen={() => void navigate({ search: { view: "buddy" } })} />}

      {desktop || !buddy ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <MyTasks me={me} />
          {buddy && <BuddyTasks buddy={buddy} />}
        </div>
      ) : (
        <Tabs
          selectedKey={tab}
          onSelectionChange={(key) => void navigate({ search: { view: key === "buddy" ? "buddy" : undefined }, replace: true })}
        >
          <Tabs.ListContainer>
            <Tabs.List aria-label="Whose tasks" className="w-full">
              <Tabs.Tab id="me" className="flex-1">
                You
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="buddy" className="flex-1">
                {firstName(buddy.user.name)}
                <Tabs.Indicator />
              </Tabs.Tab>
            </Tabs.List>
          </Tabs.ListContainer>
          <Tabs.Panel id="me" className="pt-3">
            <MyTasks me={me} />
          </Tabs.Panel>
          <Tabs.Panel id="buddy" className="pt-3">
            <BuddyTasks buddy={buddy} />
          </Tabs.Panel>
        </Tabs>
      )}
    </div>
  );
}
