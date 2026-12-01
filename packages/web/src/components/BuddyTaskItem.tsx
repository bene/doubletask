import { CHEER_EMOJIS, type Task } from "@doubletask/shared";
import { Button, Popover } from "@heroui/react";
import { Check, Heart } from "lucide-react";
import { useState } from "react";
import { useCheer } from "../lib/queries";
import { TaskMeta } from "./TaskItem";

/** Emoji picker that sends a cheer to the buddy, with a little floating confirmation. */
export function CheerButton({ taskId, label, size = "sm" }: { taskId?: string; label: string; size?: "sm" | "md" }) {
  const cheer = useCheer();
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState<{ emoji: string; key: number } | null>(null);
  return (
    <span className="relative inline-flex">
      <Popover isOpen={open} onOpenChange={setOpen}>
        <Button isIconOnly={size === "sm"} size={size} variant={size === "sm" ? "ghost" : "secondary"} aria-label={label}>
          <Heart className="size-4" />
          {size === "md" && "Cheer"}
        </Button>
        <Popover.Content placement="top" className="rounded-full">
          <Popover.Dialog aria-label={label} className="flex gap-0.5 p-1">
            {CHEER_EMOJIS.map((emoji) => (
              <Button
                key={emoji}
                isIconOnly
                variant="ghost"
                aria-label={`Send ${emoji}`}
                className="text-xl transition-transform hover:scale-125"
                onPress={() => {
                  cheer.mutate({ emoji, taskId });
                  setSent({ emoji, key: Date.now() });
                  setOpen(false);
                }}
              >
                {emoji}
              </Button>
            ))}
          </Popover.Dialog>
        </Popover.Content>
      </Popover>
      {sent && (
        <span
          key={sent.key}
          className="animate-float-up pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 text-2xl"
          aria-hidden
          onAnimationEnd={() => setSent(null)}
        >
          {sent.emoji}
        </span>
      )}
    </span>
  );
}

export function BuddyTaskItem({ task, buddyName, interactive }: { task: Task; buddyName: string; interactive: boolean }) {
  const done = task.status === "done";
  const doing = task.status === "doing";
  return (
    <li
      className={`group flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors ${doing ? "bg-buddy-soft" : ""}`}
      style={{ "--pulse-color": "var(--buddy)" } as React.CSSProperties}
    >
      <span
        className={`grid size-7 shrink-0 place-items-center rounded-full border-2 ${
          done ? "border-buddy bg-buddy text-buddy-foreground" : doing ? "animate-doing border-buddy bg-buddy-soft" : "border-border"
        }`}
        role="img"
        aria-label={done ? "Done" : doing ? "In progress" : "Not started"}
      >
        {done ? <Check className="size-4" strokeWidth={3} aria-hidden /> : doing ? <span className="size-2.5 rounded-full bg-buddy" /> : null}
      </span>
      <div className="min-w-0 flex-1">
        <p className={`truncate text-[15px] leading-snug font-medium ${done ? "text-muted line-through decoration-2" : ""}`} title={task.title}>
          {task.title}
        </p>
        <TaskMeta task={task} accent="text-buddy" />
      </div>
      {interactive && (doing || done) && (
        <CheerButton taskId={task.id} label={`Cheer ${buddyName} on for “${task.title}”`} />
      )}
    </li>
  );
}
