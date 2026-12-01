import { addDays, isPerfect, type History } from "@doubletask/shared";
import { Card, Disclosure, Modal, Skeleton, Spinner } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Check, Flame, Trophy, Users } from "lucide-react";
import { useState, type ReactNode } from "react";
import { BuddyTaskItem } from "../../components/BuddyTaskItem";
import { Heatmap } from "../../components/Heatmap";
import { heatColor, levelOf } from "../../lib/heat";
import { PageHeader } from "../../components/PageHeader";
import { UserAvatar } from "../../components/UserAvatar";
import { firstName, formatLongDate, formatShortDate, plural } from "../../lib/format";
import { dayQuery, historyQuery, overviewQuery, type Who } from "../../lib/queries";

export const Route = createFileRoute("/_app/progress")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(historyQuery("me")),
      context.queryClient.ensureQueryData(historyQuery("buddy")),
    ]).catch(() => undefined),
  component: Progress,
});

function StatTile({
  icon,
  label,
  value,
  unit,
  footnote,
  tone,
}: {
  icon: ReactNode;
  label: ReactNode;
  value: number;
  unit: string;
  footnote: ReactNode;
  tone: "me" | "buddy" | "duo";
}) {
  const ring = tone === "me" ? "bg-accent-soft text-accent" : tone === "buddy" ? "bg-buddy-soft text-buddy" : "bg-flame/15 text-flame";
  return (
    <Card>
      <Card.Content className="gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-muted">
          <span className={`grid size-8 place-items-center rounded-full ${ring}`}>{icon}</span>
          {label}
        </div>
        <p className="flex items-baseline gap-1.5">
          <span className="text-4xl font-extrabold tracking-tight tabular-nums">{value}</span>
          <span className="font-semibold text-muted">{unit}</span>
        </p>
        <p className="text-sm text-muted">{footnote}</p>
      </Card.Content>
    </Card>
  );
}

function DayDetail({ who, date, name, onClose }: { who: Who; date: string | null; name: string; onClose: () => void }) {
  const { data, isPending } = useQuery({ ...dayQuery(who, date ?? ""), enabled: !!date });
  const done = data?.tasks.filter((t) => t.status === "done").length ?? 0;
  return (
    <Modal.Backdrop isOpen={!!date} onOpenChange={(open) => !open && onClose()} variant="blur">
      <Modal.Container size="sm" placement="center">
        <Modal.Dialog>
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading>{date ? formatLongDate(date) : ""}</Modal.Heading>
            <p className="text-sm text-muted">
              {who === "me" ? "Your" : `${name}'s`} day{data ? ` · ${done} of ${data.tasks.length} done` : ""}
            </p>
          </Modal.Header>
          <Modal.Body>
            {isPending ? (
              <div className="grid place-items-center py-8">
                <Spinner />
              </div>
            ) : !data?.tasks.length ? (
              <p className="py-6 text-center text-muted">Nothing was planned this day.</p>
            ) : (
              <ul className="-mx-3 space-y-0.5" style={who === "me" ? ({ "--buddy": "var(--accent)" } as React.CSSProperties) : undefined}>
                {data.tasks.map((t) => (
                  <BuddyTaskItem key={t.id} task={t} buddyName={name} interactive={false} />
                ))}
              </ul>
            )}
          </Modal.Body>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}

function RecentDaysList({ history, who }: { history: History; who: Who }) {
  const byDate = new Map(history.days.map((d) => [d.date, d]));
  const rows = Array.from({ length: 14 }, (_, i) => addDays(history.today, -i));
  return (
    <Disclosure>
      <Disclosure.Heading>
        <Disclosure.Trigger className="inline-flex items-center gap-1 text-sm font-semibold text-muted">
          Last 14 days as a list
          <Disclosure.Indicator />
        </Disclosure.Trigger>
      </Disclosure.Heading>
      <Disclosure.Content>
        <Disclosure.Body>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="py-1.5 font-semibold">Day</th>
                <th className="py-1.5 font-semibold">Done</th>
                <th className="py-1.5 text-right font-semibold">Result</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((date) => {
                const d = byDate.get(date);
                return (
                  <tr key={date} className="border-t border-separator">
                    <td className="py-2">{formatShortDate(date)}</td>
                    <td className="py-2 tabular-nums">
                      <span className="mr-2 inline-block size-2.5 rounded-[3px] align-middle" style={{ background: heatColor(who, levelOf(d)) }} />
                      {d?.planned ? `${d.done} / ${d.planned}` : "—"}
                    </td>
                    <td className="py-2 text-right">
                      {isPerfect(d) ? (
                        <span className="inline-flex items-center gap-1 font-semibold">
                          <Check className="size-3.5" aria-hidden /> Perfect
                        </span>
                      ) : date === history.today ? (
                        <span className="text-muted">In progress</span>
                      ) : d?.planned ? (
                        <span className="text-muted">Missed</span>
                      ) : (
                        <span className="text-muted">No plan</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Disclosure.Body>
      </Disclosure.Content>
    </Disclosure>
  );
}

function HistoryCard({ who }: { who: Who }) {
  const { data } = useQuery(historyQuery(who));
  const [selected, setSelected] = useState<string | null>(null);
  if (!data) {
    return (
      <Card>
        <Card.Content>
          <Skeleton className="h-40 rounded-xl" />
        </Card.Content>
      </Card>
    );
  }
  const name = firstName(data.user.name);
  return (
    <Card>
      <Card.Header className="flex flex-row items-center gap-3">
        <UserAvatar name={data.user.name} who={who} size="sm" />
        <div className="min-w-0 flex-1">
          <Card.Title>{who === "me" ? "Your year" : `${name}'s year`}</Card.Title>
          <Card.Description>
            {plural(data.perfectDays, "perfect day")} · {plural(data.totalDone, "task")} done · best streak {data.streak.longest}
          </Card.Description>
        </div>
      </Card.Header>
      <Card.Content className="gap-4">
        <Heatmap days={data.days} today={data.today} who={who} onSelect={setSelected} selected={selected} />
        <RecentDaysList history={data} who={who} />
      </Card.Content>
      <DayDetail who={who} date={selected} name={name} onClose={() => setSelected(null)} />
    </Card>
  );
}

function Progress() {
  const { data } = useQuery(overviewQuery);
  if (!data) return <PageHeader eyebrow="Progress" title="Streaks" />;
  const { me, buddy, duoStreak } = data;
  const buddyName = buddy ? firstName(buddy.user.name) : "Buddy";

  const streakFootnote = (s: typeof me.streak, whose: string) =>
    s.todayComplete
      ? "Today's done ✓"
      : s.atRisk
        ? `Finish today to make it ${s.current + 1}`
        : `${whose} best: ${plural(s.longest, "day")}`;

  return (
    <div className="space-y-4">
      <PageHeader eyebrow="Progress" title="Streaks & history" />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          tone="me"
          icon={<Flame className="size-4" />}
          label="Your streak"
          value={me.streak.current}
          unit={me.streak.current === 1 ? "day" : "days"}
          footnote={streakFootnote(me.streak, "Your")}
        />
        {buddy && (
          <StatTile
            tone="buddy"
            icon={<Flame className="size-4" />}
            label={`${buddyName}'s streak`}
            value={buddy.streak.current}
            unit={buddy.streak.current === 1 ? "day" : "days"}
            footnote={streakFootnote(buddy.streak, `${buddyName}'s`)}
          />
        )}
        <StatTile
          tone="duo"
          icon={duoStreak > 0 ? <Trophy className="size-4" /> : <Users className="size-4" />}
          label="Duo streak"
          value={duoStreak}
          unit={duoStreak === 1 ? "day" : "days"}
          footnote={duoStreak > 0 ? "Days you both nailed it" : "Both finish everything on the same day to start one"}
        />
      </div>
      <HistoryCard who="me" />
      {buddy && <HistoryCard who="buddy" />}
    </div>
  );
}
