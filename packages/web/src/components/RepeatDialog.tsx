import {
  addDays,
  describeRepeat,
  MAX_REPEAT_INTERVAL,
  nextOccurrence,
  ORDINAL_NAMES,
  ordinalSuffix,
  resolveRepeat,
  sameRepeat,
  WEEKDAY_NAMES,
  weekdayOf,
  type Repeat,
  type RepeatFreq,
} from "@doubletask/shared";
import { Button, Input, Label, ListBox, Modal, NumberField, Select, ToggleButton, ToggleButtonGroup } from "@heroui/react";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { formatDate, formatShortDate } from "../lib/format";

/** The quick choices, like Apple Reminders: they follow the day the repeat starts on. */
function repeatPresets(anchor: string): { id: string; label: string; repeat: Repeat | null }[] {
  const weekday = weekdayOf(anchor);
  const rules: [string, Repeat | null][] = [
    ["never", null],
    ["daily", { freq: "daily", interval: 1 }],
    ["weekdays", { freq: "weekly", interval: 1, weekdays: [1, 2, 3, 4, 5] }],
    ["weekends", { freq: "weekly", interval: 1, weekdays: [0, 6] }],
    ["weekly", { freq: "weekly", interval: 1, weekdays: [weekday] }],
    ["biweekly", { freq: "weekly", interval: 2, weekdays: [weekday] }],
    ["monthly", { freq: "monthly", interval: 1, monthDays: [Number(anchor.slice(8))] }],
    ["yearly", { freq: "yearly", interval: 1 }],
  ];
  // "Every weekend" and "Every Saturday" both make sense on a Saturday; "Every weekday" and "Every day" never clash.
  return rules.map(([id, repeat]) => ({ id, repeat, label: repeat ? describeRepeat(repeat, anchor) : "Never" }));
}

const FREQS: { id: RepeatFreq; label: string; unit: string }[] = [
  { id: "daily", label: "Daily", unit: "day" },
  { id: "weekly", label: "Weekly", unit: "week" },
  { id: "monthly", label: "Monthly", unit: "month" },
  { id: "yearly", label: "Yearly", unit: "year" },
];

/** Monday first, like the summaries. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];

interface Draft {
  freq: RepeatFreq;
  interval: number;
  weekdays: number[];
  monthMode: "each" | "on";
  monthDays: number[];
  ordinal: { nth: number; weekday: number | null };
  until: string | null;
}

function toDraft(rule: Repeat | null, anchor: string): Draft {
  const r = resolveRepeat(rule ?? { freq: "weekly", interval: 1 }, anchor);
  const day = Number(anchor.slice(8));
  return {
    freq: r.freq,
    interval: r.interval,
    weekdays: r.weekdays ?? [weekdayOf(anchor)],
    monthMode: r.ordinal ? "on" : "each",
    monthDays: r.monthDays ?? [day],
    ordinal: r.ordinal ?? { nth: Math.min(Math.ceil(day / 7), 4), weekday: weekdayOf(anchor) },
    until: r.until ?? null,
  };
}

function fromDraft(d: Draft): Repeat {
  const rule: Repeat = { freq: d.freq, interval: d.interval, until: d.until };
  if (d.freq === "weekly") rule.weekdays = d.weekdays;
  if (d.freq === "monthly") {
    if (d.monthMode === "on") rule.ordinal = d.ordinal;
    else rule.monthDays = d.monthDays;
  }
  return rule;
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const toggle = (list: number[], value: number) =>
  list.includes(value) ? (list.length > 1 ? list.filter((v) => v !== value) : list) : [...list, value].sort((a, b) => a - b);

function DayToggle({ pressed, onPress, label, children }: { pressed: boolean; onPress: () => void; label?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={label}
      onClick={onPress}
      className={`outline-none focus-visible:focus-ring grid aspect-square w-full max-w-10 cursor-pointer place-items-center justify-self-center rounded-full text-sm font-semibold tabular-nums transition-colors ${
        pressed ? "bg-accent text-accent-foreground" : "bg-surface-secondary hover:bg-accent-soft"
      }`}
    >
      {children}
    </button>
  );
}

function SimpleSelect<K extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: K;
  options: { id: K; label: string }[];
  onChange: (value: K) => void;
}) {
  return (
    <Select
      aria-label={label}
      selectedKey={String(value)}
      onSelectionChange={(key) => {
        const option = options.find((o) => String(o.id) === key);
        if (option) onChange(option.id);
      }}
      variant="secondary"
      className="min-w-0 flex-1"
    >
      <Select.Trigger>
        <Select.Value />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover>
        <ListBox>
          {options.map((o) => (
            <ListBox.Item key={String(o.id)} id={String(o.id)} textValue={o.label}>
              <Label>{o.label}</Label>
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-muted">{label}</p>
      {children}
    </div>
  );
}

/** The next few days it lands on, to make sure a rule means what you think. */
function upcoming(rule: Repeat, anchor: string, from: string, count = 3) {
  const out: string[] = [];
  let date: string | null = from;
  while (date && out.length < count) {
    date = nextOccurrence(rule, anchor, date);
    if (date) {
      out.push(date);
      date = addDays(date, 1);
    }
  }
  return out;
}

function CustomEditor({ draft, setDraft, anchor, from }: { draft: Draft; setDraft: (d: Draft) => void; anchor: string; from: string }) {
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const rule = fromDraft(draft);
  const unit = FREQS.find((f) => f.id === draft.freq)!.unit;
  const next = upcoming(rule, anchor, from);

  return (
    <div className="space-y-5">
      <ToggleButtonGroup
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[draft.freq]}
        onSelectionChange={(keys) => {
          const freq = [...keys][0];
          if (freq) set({ freq: freq as RepeatFreq });
        }}
        size="sm"
        fullWidth
        aria-label="Frequency"
      >
        {FREQS.map((f, i) => (
          <ToggleButton key={f.id} id={f.id}>
            {i > 0 && <ToggleButtonGroup.Separator />}
            {f.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      <div className="flex items-center gap-3">
        <span className="text-sm font-semibold text-muted">Every</span>
        <NumberField
          aria-label={`Number of ${unit}s`}
          value={draft.interval}
          minValue={1}
          maxValue={MAX_REPEAT_INTERVAL}
          onChange={(n) => set({ interval: Number.isFinite(n) ? Math.min(MAX_REPEAT_INTERVAL, Math.max(1, Math.round(n))) : 1 })}
          variant="secondary"
          className="w-32"
        >
          <NumberField.Group>
            <NumberField.DecrementButton />
            <NumberField.Input className="text-center" />
            <NumberField.IncrementButton />
          </NumberField.Group>
        </NumberField>
        <span className="text-sm font-semibold">{draft.interval === 1 ? unit : `${unit}s`}</span>
      </div>

      {draft.freq === "weekly" && (
        <Row label="On">
          <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Days of the week">
            {WEEK.map((d) => (
              <DayToggle key={d} pressed={draft.weekdays.includes(d)} label={WEEKDAY_NAMES[d]} onPress={() => set({ weekdays: toggle(draft.weekdays, d) })}>
                {WEEKDAY_NAMES[d]!.slice(0, 2)}
              </DayToggle>
            ))}
          </div>
        </Row>
      )}

      {draft.freq === "monthly" && (
        <div className="space-y-3">
          <ToggleButtonGroup
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[draft.monthMode]}
            onSelectionChange={(keys) => {
              const mode = [...keys][0];
              if (mode) set({ monthMode: mode as Draft["monthMode"] });
            }}
            size="sm"
            fullWidth
            aria-label="Which days of the month"
          >
            <ToggleButton id="each">On days</ToggleButton>
            <ToggleButton id="on">
              <ToggleButtonGroup.Separator />
              On the…
            </ToggleButton>
          </ToggleButtonGroup>
          {draft.monthMode === "each" ? (
            <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Days of the month">
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <DayToggle key={d} pressed={draft.monthDays.includes(d)} label={ordinalSuffix(d)} onPress={() => set({ monthDays: toggle(draft.monthDays, d) })}>
                  {d}
                </DayToggle>
              ))}
            </div>
          ) : (
            <div className="flex gap-2">
              <SimpleSelect
                label="Which one"
                value={draft.ordinal.nth}
                options={[1, 2, 3, 4, 5, -1].map((n) => ({ id: n, label: capitalize(ORDINAL_NAMES[n]!) }))}
                onChange={(nth) => set({ ordinal: { ...draft.ordinal, nth } })}
              />
              <SimpleSelect
                label="Day"
                value={draft.ordinal.weekday ?? -1}
                options={[...WEEK.map((d) => ({ id: d, label: WEEKDAY_NAMES[d]! })), { id: -1, label: "day of the month" }]}
                onChange={(weekday) => set({ ordinal: { ...draft.ordinal, weekday: weekday === -1 ? null : weekday } })}
              />
            </div>
          )}
          {draft.monthMode === "each" && draft.monthDays.some((d) => d > 28) && (
            <p className="text-xs text-muted">In shorter months, days past the end land on the last day.</p>
          )}
        </div>
      )}

      {draft.freq === "yearly" && (
        <p className="text-sm">
          On <span className="font-semibold">{formatDate(anchor, { month: "long", day: "numeric" })}</span>
        </p>
      )}

      <Row label="Ends">
        <div className="flex flex-wrap items-center gap-2">
          <ToggleButtonGroup
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[draft.until ? "date" : "never"]}
            onSelectionChange={(keys) => {
              const end = [...keys][0];
              set({ until: end === "date" ? (draft.until ?? addDays(anchor, 30)) : null });
            }}
            size="sm"
            aria-label="When it ends"
          >
            <ToggleButton id="never">Never</ToggleButton>
            <ToggleButton id="date">
              <ToggleButtonGroup.Separator />
              On a date
            </ToggleButton>
          </ToggleButtonGroup>
          {draft.until && (
            <Input
              type="date"
              aria-label="Last day"
              value={draft.until}
              min={anchor}
              variant="secondary"
              onChange={(e) => e.target.value && set({ until: e.target.value < anchor ? anchor : e.target.value })}
              className="h-9 w-auto"
            />
          )}
        </div>
      </Row>

      <div className="rounded-2xl bg-surface-secondary p-3.5" aria-live="polite">
        <p className="font-semibold">{describeRepeat(rule, anchor)}</p>
        <p className="mt-0.5 text-sm text-muted">
          {next.length ? `Next: ${next.map(formatShortDate).join(" · ")}` : "It doesn't come up again."}
        </p>
      </div>
    </div>
  );
}

/**
 * Pick how a task repeats: tap a preset and you're done, or build your own
 * under Custom. `anchor` is the day the repeat starts from; `from` is where the
 * "next" dates start (today, for repeats that started in the past).
 */
export function RepeatDialog({
  isOpen,
  onOpenChange,
  anchor,
  from = anchor,
  value,
  title,
  onSave,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  anchor: string;
  from?: string;
  value: Repeat | null;
  title?: string;
  onSave: (repeat: Repeat | null) => void;
}) {
  const [view, setView] = useState<"presets" | "custom">("presets");
  const [draft, setDraft] = useState(() => toDraft(value, anchor));
  // Start fresh each time it opens (but not when the task refreshes while it's open).
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      setView("presets");
      setDraft(toDraft(value, anchor));
    }
  }

  const presets = repeatPresets(anchor);
  const selected = presets.find((p) => sameRepeat(p.repeat, value, anchor));
  const isCustom = !selected;

  const save = (repeat: Repeat | null) => {
    onOpenChange(false);
    if (!sameRepeat(repeat, value, anchor)) onSave(repeat);
  };

  return (
    <Modal.Backdrop isOpen={isOpen} onOpenChange={onOpenChange} variant="blur">
      <Modal.Container size="sm" placement="center" scroll="inside">
        <Modal.Dialog>
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading>{view === "custom" ? "Custom repeat" : "Repeat"}</Modal.Heading>
            {title && <p className="truncate text-sm text-muted">{title}</p>}
          </Modal.Header>
          <Modal.Body>
            {view === "presets" ? (
              <div className="-mx-2 space-y-1">
                <ListBox
                  aria-label="Repeat"
                  selectionMode="single"
                  selectedKeys={selected ? [selected.id] : []}
                  onSelectionChange={(keys) => {
                    const id = [...keys][0];
                    // Tapping the current choice deselects it: keep it and close.
                    const preset = presets.find((p) => p.id === id) ?? selected;
                    save(preset ? preset.repeat : value);
                  }}
                >
                  {presets.map((p) => (
                    <ListBox.Item key={p.id} id={p.id} textValue={p.label}>
                      <Label>{p.label}</Label>
                      <ListBox.ItemIndicator />
                    </ListBox.Item>
                  ))}
                </ListBox>
                <div className="mx-2 border-t border-border" />
                <button
                  type="button"
                  onClick={() => setView("custom")}
                  className="outline-none focus-visible:focus-ring flex w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-surface-secondary"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-foreground">Custom…</span>
                    {isCustom && value && <span className="block truncate text-xs text-muted">{describeRepeat(value, anchor)}</span>}
                  </span>
                  {isCustom && <Check className="size-4 text-accent" aria-label="Selected" />}
                  <ChevronRight className="size-4 text-muted" aria-hidden />
                </button>
              </div>
            ) : (
              <CustomEditor draft={draft} setDraft={setDraft} anchor={anchor} from={from} />
            )}
          </Modal.Body>
          {view === "custom" && (
            <Modal.Footer>
              <Button variant="secondary" onPress={() => setView("presets")}>
                <ChevronLeft className="size-4" /> Back
              </Button>
              <Button onPress={() => save(fromDraft(draft))}>Done</Button>
            </Modal.Footer>
          )}
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
