import { describeRepeat, LIMITS, type Repeat } from "@doubletask/shared";
import { Button, InputGroup, TextField, Tooltip } from "@heroui/react";
import { CornerDownLeft, Plus, Repeat as RepeatIcon, X } from "lucide-react";
import { useRef, useState } from "react";
import { useAddTask } from "../lib/queries";
import { RepeatDialog } from "./RepeatDialog";

/** Rapid-fire task entry: Enter adds, focus stays for the next one. The ↻ button makes the next task repeat. */
export function AddTaskInput({
  date,
  placeholder = "Add a task…",
  initialValue = "",
  autoFocus,
  disabled,
}: {
  date: string;
  placeholder?: string;
  initialValue?: string;
  autoFocus?: boolean;
  disabled?: boolean;
}) {
  const add = useAddTask();
  const [value, setValue] = useState(initialValue);
  const [repeat, setRepeat] = useState<Repeat | null>(null);
  const [picking, setPicking] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const submit = () => {
    const title = value.trim();
    if (!title) return;
    add.mutate({ id: crypto.randomUUID(), date, title, repeat });
    setValue("");
    setRepeat(null);
    inputRef.current?.focus();
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <TextField aria-label={placeholder} value={value} onChange={setValue} isDisabled={disabled} fullWidth>
        <InputGroup fullWidth className="h-12 rounded-2xl">
          <InputGroup.Prefix>
            <Plus className="size-5 text-muted" aria-hidden />
          </InputGroup.Prefix>
          <InputGroup.Input
            ref={inputRef}
            placeholder={placeholder}
            maxLength={LIMITS.titleMax}
            autoFocus={autoFocus}
            enterKeyHint="done"
            autoComplete="off"
            className="text-[15px]"
          />
          <InputGroup.Suffix className="gap-0.5 pr-1.5">
            <Tooltip delay={400}>
              <Button
                size="sm"
                isIconOnly
                variant={repeat ? "secondary" : "ghost"}
                aria-label={repeat ? `Repeats ${describeRepeat(repeat, date).toLowerCase()}. Change` : "Repeat"}
                isDisabled={disabled}
                onPress={() => setPicking(true)}
                className={repeat ? "text-accent" : "text-muted"}
              >
                <RepeatIcon className="size-4" />
              </Button>
              <Tooltip.Content>Repeat</Tooltip.Content>
            </Tooltip>
            <Button
              type="submit"
              size="sm"
              isIconOnly
              aria-label="Add task"
              isDisabled={!value.trim()}
              className={value.trim() ? "" : "opacity-0"}
            >
              <CornerDownLeft className="size-4" />
            </Button>
          </InputGroup.Suffix>
        </InputGroup>
      </TextField>
      {repeat && (
        <p className="mt-1.5 flex items-center gap-1.5 px-1 text-xs font-medium text-accent">
          <RepeatIcon className="size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 truncate">{describeRepeat(repeat, date)}</span>
          <button
            type="button"
            aria-label="Don't repeat"
            onClick={() => setRepeat(null)}
            className="outline-none focus-visible:focus-ring -m-1 grid shrink-0 cursor-pointer place-items-center rounded-full p-1 text-muted hover:text-foreground"
          >
            <X className="size-3.5" aria-hidden />
          </button>
        </p>
      )}
      <RepeatDialog
        isOpen={picking}
        onOpenChange={setPicking}
        anchor={date}
        value={repeat}
        title={value.trim() || undefined}
        onSave={(next) => {
          setRepeat(next);
          inputRef.current?.focus();
        }}
      />
    </form>
  );
}
