import { LIMITS } from "@doubletask/shared";
import { Button, InputGroup, TextField } from "@heroui/react";
import { CornerDownLeft, Plus } from "lucide-react";
import { useRef, useState } from "react";
import { useAddTask } from "../lib/queries";

/** Rapid-fire task entry: Enter adds, focus stays for the next one. */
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
  const inputRef = useRef<HTMLInputElement>(null);

  const submit = () => {
    const title = value.trim();
    if (!title) return;
    add.mutate({ id: crypto.randomUUID(), date, title });
    setValue("");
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
          <InputGroup.Suffix className="pr-1.5">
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
    </form>
  );
}
