import { addDays, describeRepeat, type Task } from "@doubletask/shared";
import { Button, Chip, Dropdown, Input, Label, Tooltip } from "@heroui/react";
import { ArrowDown, ArrowUp, Check, Lock, MoreHorizontal, Pause, Pencil, Play, Repeat as RepeatIcon, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { formatDayFrom, formatDuration, formatLongDate, formatTime } from "../lib/format";
import { useNow } from "../lib/hooks";
import { useDeleteTask, useUpdateTask } from "../lib/queries";
import { InfoTip } from "./InfoTip";
import { RepeatDialog } from "./RepeatDialog";

/** Live "in progress for 12m" / "done at 11:42" line under a task title. */
export function TaskMeta({ task, accent }: { task: Task; accent: "text-accent" | "text-buddy" }) {
  const now = useNow(task.status === "doing" ? 15_000 : 60_000);
  let meta: ReactNode = null;
  if (task.status === "doing" && task.startedAt) {
    meta = (
      <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
        <span className={`size-1.5 rounded-full ${accent === "text-accent" ? "bg-accent" : "bg-buddy"} animate-pulse`} />
        In progress · {formatDuration(now - task.startedAt)}
      </span>
    );
  } else if (task.status === "done" && task.completedAt) {
    meta = (
      <span>
        Done {formatTime(task.completedAt)}
        {task.startedAt && task.completedAt - task.startedAt > 60_000
          ? ` · took ${formatDuration(task.completedAt - task.startedAt)}`
          : ""}
      </span>
    );
  }
  if (!meta && !task.late && !task.repeat && !task.carriedFrom && !task.carriedTo) return null;
  return (
    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
      {meta}
      {task.carriedFrom && (
        <InfoTip
          delay={200}
          tip={`Not finished on ${formatLongDate(task.carriedFrom)}, so it moved on. It counts toward the streak, but it can be removed any time.`}
        >
          <Chip size="sm" variant="soft" className="h-5 text-[11px]">
            From {formatDayFrom(task.carriedFrom, task.date)}
          </Chip>
        </InfoTip>
      )}
      {task.carriedTo && task.status !== "done" && (
        <span>Moved on to {task.carriedTo === addDays(task.date, 1) ? "the next day" : formatDayFrom(task.carriedTo, task.date)}</span>
      )}
      {task.repeat && (
        // Occurrences always land on a day the rule allows, so it anchors the description.
        <span className="inline-flex min-w-0 items-center gap-1">
          <RepeatIcon className="size-3 shrink-0" aria-label="Repeats" />
          {describeRepeat(task.repeat, task.carriedFrom ?? task.date)}
        </span>
      )}
      {task.late && (
        <InfoTip delay={200} tip="Added after the 10 PM deadline — doesn't count toward the streak.">
          <Chip size="sm" variant="soft" color="warning" className="h-5 text-[11px]">
            Extra
          </Chip>
        </InfoTip>
      )}
    </div>
  );
}

function StatusCircle({ task, onToggle, disabled }: { task: Task; onToggle: () => void; disabled?: boolean }) {
  const done = task.status === "done";
  const doing = task.status === "doing";
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      aria-label={done ? `Mark “${task.title}” as not done` : `Mark “${task.title}” as done`}
      aria-pressed={done}
      className={`outline-none focus-visible:focus-ring grid size-7 shrink-0 cursor-pointer place-items-center rounded-full border-2 transition-all duration-200 disabled:cursor-default ${
        done
          ? "border-accent bg-accent text-accent-foreground"
          : doing
            ? "animate-doing border-accent bg-accent-soft"
            : "border-border hover:border-accent hover:bg-accent-soft"
      }`}
    >
      {done ? (
        <Check className="animate-pop size-4" strokeWidth={3} aria-hidden />
      ) : doing ? (
        <span className="size-2.5 rounded-full bg-accent" aria-hidden />
      ) : null}
    </button>
  );
}

/** One of my tasks. `mode="today"` shows work controls; `mode="plan"` shows planning controls. */
export function TaskItem({
  task,
  mode,
  canEdit,
  dragHandle,
  onMove,
  liProps,
}: {
  task: Task;
  mode: "today" | "plan";
  /** Whether the task may be renamed / removed (plan not locked, an extra, or carried over). */
  canEdit: boolean;
  dragHandle?: ReactNode;
  /** Keyboard-accessible reordering; `null` direction entries are hidden. */
  onMove?: { up?: () => void; down?: () => void };
  liProps?: React.LiHTMLAttributes<HTMLLIElement>;
}) {
  const update = useUpdateTask();
  const remove = useDeleteTask();
  const [editing, setEditing] = useState(false);
  const [pickingRepeat, setPickingRepeat] = useState(false);
  const [draft, setDraft] = useState(task.title);
  const done = task.status === "done";
  const doing = task.status === "doing";

  const saveTitle = () => {
    setEditing(false);
    const title = draft.trim();
    if (title && title !== task.title) update.mutate({ id: task.id, title });
    else setDraft(task.title);
  };

  return (
    <li
      {...liProps}
      className={`group relative flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors ${
        doing ? "bg-accent-soft" : "hover:bg-surface-secondary"
      } ${liProps?.className ?? ""}`}
    >
      {dragHandle}
      {mode === "today" ? (
        <StatusCircle task={task} onToggle={() => update.mutate({ id: task.id, status: done ? "todo" : "done" })} />
      ) : (
        <span className="grid size-7 shrink-0 place-items-center rounded-full border-2 border-dashed border-border" aria-hidden />
      )}

      <div className="min-w-0 flex-1">
        {editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveTitle();
            }}
          >
            <Label className="sr-only" htmlFor={`edit-${task.id}`}>
              Task name
            </Label>
            <Input
              id={`edit-${task.id}`}
              autoFocus
              value={draft}
              maxLength={140}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={saveTitle}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setDraft(task.title);
                  setEditing(false);
                }
              }}
              className="h-8 w-full text-[15px]"
            />
          </form>
        ) : (
          <p
            className={`truncate text-[15px] leading-snug font-medium transition-colors ${done ? "text-muted line-through decoration-2" : ""}`}
            onDoubleClick={() => canEdit && setEditing(true)}
            title={task.title}
          >
            {task.title}
          </p>
        )}
        <TaskMeta task={task} accent="text-accent" />
      </div>

      {mode === "today" && !done && (
        <Tooltip delay={400}>
          <Button
            isIconOnly
            size="sm"
            variant={doing ? "secondary" : "ghost"}
            aria-label={doing ? `Pause “${task.title}”` : `Start “${task.title}”`}
            onPress={() => update.mutate({ id: task.id, status: doing ? "todo" : "doing" })}
            className={doing ? "" : "opacity-70 group-hover:opacity-100"}
          >
            {doing ? <Pause className="size-4" /> : <Play className="size-4" />}
          </Button>
          <Tooltip.Content>{doing ? "Pause" : "Start — your buddy gets notified"}</Tooltip.Content>
        </Tooltip>
      )}

      <Dropdown>
        <Button isIconOnly size="sm" variant="ghost" aria-label={`More actions for “${task.title}”`} className="opacity-60 group-hover:opacity-100">
          <MoreHorizontal className="size-4" />
        </Button>
        <Dropdown.Popover placement="bottom end">
          <Dropdown.Menu
            disabledKeys={canEdit ? [] : ["rename", "delete"]}
            onAction={(key) => {
              if (key === "rename") setEditing(true);
              if (key === "repeat") setPickingRepeat(true);
              if (key === "delete") remove.mutate(task);
              if (key === "done") update.mutate({ id: task.id, status: done ? "todo" : "done" });
              if (key === "up") onMove?.up?.();
              if (key === "down") onMove?.down?.();
            }}
          >
            {mode === "today" ? (
              <Dropdown.Item id="done" textValue={done ? "Mark as not done" : "Mark as done"}>
                <Check className="size-4" />
                <Label>{done ? "Mark as not done" : "Mark as done"}</Label>
              </Dropdown.Item>
            ) : null}
            {onMove?.up ? (
              <Dropdown.Item id="up" textValue="Move up">
                <ArrowUp className="size-4" />
                <Label>Move up</Label>
              </Dropdown.Item>
            ) : null}
            {onMove?.down ? (
              <Dropdown.Item id="down" textValue="Move down">
                <ArrowDown className="size-4" />
                <Label>Move down</Label>
              </Dropdown.Item>
            ) : null}
            <Dropdown.Item id="rename" textValue="Rename">
              <Pencil className="size-4" />
              <Label>Rename</Label>
            </Dropdown.Item>
            <Dropdown.Item id="repeat" textValue={task.repeat ? "Change repeat" : "Repeat"}>
              <RepeatIcon className="size-4" />
              <Label>{task.repeat ? "Change repeat…" : "Repeat…"}</Label>
            </Dropdown.Item>
            <Dropdown.Item id="delete" textValue="Remove" variant="danger">
              <Trash2 className="size-4" />
              <Label>Remove</Label>
            </Dropdown.Item>
          </Dropdown.Menu>
          {!canEdit && (
            <p className="flex max-w-56 items-start gap-1.5 px-3 pt-1 pb-2.5 text-xs text-muted">
              <Lock className="mt-px size-3 shrink-0" aria-hidden />
              The plan locked at 10 PM — planned tasks stay on the list.
            </p>
          )}
        </Dropdown.Popover>
      </Dropdown>
      <RepeatDialog
        isOpen={pickingRepeat}
        onOpenChange={setPickingRepeat}
        anchor={task.date}
        value={task.repeat}
        title={task.title}
        onSave={(repeat) => update.mutate({ id: task.id, repeat })}
      />
    </li>
  );
}
