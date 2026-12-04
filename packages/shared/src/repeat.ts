import { addDays, diffDays, isValidDate } from "./dates.ts";

export type RepeatFreq = "daily" | "weekly" | "monthly" | "yearly";

/**
 * When a repeating task comes back. Every rule is anchored on the date the
 * repeat was set for (its start): that fixes which weeks count for "every 2
 * weeks" and the day for "every year".
 */
export interface Repeat {
  freq: RepeatFreq;
  /** Every `interval` days / weeks / months / years. */
  interval: number;
  /** Weekly: the days it lands on, 0 = Sunday … 6 = Saturday. */
  weekdays?: number[];
  /** Monthly: days of the month, 1–31. Months that are too short use their last day. */
  monthDays?: number[];
  /** Monthly, instead of `monthDays`: "the second Tuesday", "the last day". `nth` is 1–5 or -1 for the last one; no weekday means any day. */
  ordinal?: { nth: number; weekday: number | null };
  /** Last day it can land on, inclusive. */
  until?: string | null;
}

/** A repeating task, as listed for its owner. */
export interface Series {
  id: string;
  title: string;
  repeat: Repeat;
  startDate: string;
  /** The next day it lands on, from today on; null once it has ended. */
  next: string | null;
}

export const MAX_REPEAT_INTERVAL = 99;

const parts = (date: string) => {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return { y, m, d };
};

const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** 0 = Sunday … 6 = Saturday */
export const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

const mondayOf = (date: string) => addDays(date, -((weekdayOf(date) + 6) % 7));

const sortedUnique = (list: number[]) => [...new Set(list)].sort((a, b) => a - b);

/** Whether a repeating task that started on `start` lands on `date`. */
export function occursOn(rule: Repeat, start: string, date: string): boolean {
  if (date < start || (rule.until && date > rule.until)) return false;
  const s = parts(start);
  const { y, m, d } = parts(date);
  switch (rule.freq) {
    case "daily":
      return diffDays(date, start) % rule.interval === 0;
    case "weekly": {
      const weeks = diffDays(mondayOf(date), mondayOf(start)) / 7;
      const days = rule.weekdays?.length ? rule.weekdays : [weekdayOf(start)];
      return weeks % rule.interval === 0 && days.includes(weekdayOf(date));
    }
    case "monthly": {
      if (((y - s.y) * 12 + (m - s.m)) % rule.interval !== 0) return false;
      const last = daysInMonth(y, m);
      if (rule.ordinal) {
        const { nth, weekday } = rule.ordinal;
        if (weekday === null) return nth === -1 ? d === last : d === nth;
        if (weekdayOf(date) !== weekday) return false;
        return nth === -1 ? d + 7 > last : Math.ceil(d / 7) === nth;
      }
      const days = rule.monthDays?.length ? rule.monthDays : [s.d];
      return days.some((day) => Math.min(day, last) === d);
    }
    case "yearly":
      return (y - s.y) % rule.interval === 0 && m === s.m && d === Math.min(s.d, daysInMonth(y, m));
  }
}

/** The first day on or after `from` that the task lands on, or null if it has ended. */
export function nextOccurrence(rule: Repeat, start: string, from: string): string | null {
  let date = from > start ? from : start;
  // Long enough for "every 99 years", but bail out quickly on rules that have ended.
  const limit = addDays(date, (rule.freq === "yearly" ? 366 * rule.interval : 366 * 8) + 7);
  for (; date <= limit; date = addDays(date, 1)) {
    if (rule.until && date > rule.until) return null;
    if (occursOn(rule, start, date)) return date;
  }
  return null;
}

const intIn = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

/** Validate untrusted input into a canonical rule, or null if it doesn't make sense. */
export function normalizeRepeat(input: unknown): Repeat | null {
  if (!input || typeof input !== "object") return null;
  const r = input as Record<string, unknown>;
  if (r.freq !== "daily" && r.freq !== "weekly" && r.freq !== "monthly" && r.freq !== "yearly") return null;
  const interval = r.interval ?? 1;
  if (!intIn(interval, 1, MAX_REPEAT_INTERVAL)) return null;
  const until = r.until ?? null;
  if (until !== null && !isValidDate(until)) return null;
  const out: Repeat = { freq: r.freq, interval, until };

  if (r.freq === "weekly" && Array.isArray(r.weekdays) && r.weekdays.length) {
    if (!r.weekdays.every((d) => intIn(d, 0, 6))) return null;
    out.weekdays = sortedUnique(r.weekdays as number[]);
  }
  if (r.freq === "monthly") {
    if (r.ordinal && typeof r.ordinal === "object") {
      const { nth, weekday } = r.ordinal as Record<string, unknown>;
      if (!(nth === -1 || intIn(nth, 1, 5))) return null;
      if (!(weekday === null || weekday === undefined || intIn(weekday, 0, 6))) return null;
      out.ordinal = { nth: nth as number, weekday: (weekday as number | undefined) ?? null };
    } else if (Array.isArray(r.monthDays) && r.monthDays.length) {
      if (!r.monthDays.every((d) => intIn(d, 1, 31))) return null;
      out.monthDays = sortedUnique(r.monthDays as number[]);
    }
  }
  return out;
}

/** Fill in the anchor-derived defaults, so two rules that mean the same thing compare equal. */
export function resolveRepeat(rule: Repeat, start: string): Repeat {
  const out: Repeat = { freq: rule.freq, interval: rule.interval, until: rule.until ?? null };
  if (rule.freq === "weekly") out.weekdays = rule.weekdays?.length ? sortedUnique(rule.weekdays) : [weekdayOf(start)];
  if (rule.freq === "monthly") {
    if (rule.ordinal) out.ordinal = { nth: rule.ordinal.nth, weekday: rule.ordinal.weekday ?? null };
    else out.monthDays = rule.monthDays?.length ? sortedUnique(rule.monthDays) : [parts(start).d];
  }
  return out;
}

export const sameRepeat = (a: Repeat | null, b: Repeat | null, start: string) =>
  a === b || (!!a && !!b && JSON.stringify(resolveRepeat(a, start)) === JSON.stringify(resolveRepeat(b, start)));

// ---------------------------------------------------------------------------
// Human copy ("Every 2 weeks on Monday and Thursday")
// ---------------------------------------------------------------------------

export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;
export const ORDINAL_NAMES: Record<number, string> = { 1: "first", 2: "second", 3: "third", 4: "fourth", 5: "fifth", [-1]: "last" };

export function ordinalSuffix(n: number) {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
}

const list = (items: string[]) =>
  items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

const every = (interval: number, unit: string) =>
  interval === 1 ? `Every ${unit}` : interval === 2 ? `Every other ${unit}` : `Every ${interval} ${unit}s`;

function weekdaysCopy(days: number[]) {
  const key = days.join("");
  if (key === "12345") return "weekday";
  if (key === "06") return "weekend";
  if (key === "0123456") return "day";
  const short = days.length > 2;
  // Start the week on Monday for display.
  const ordered = [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  return list(ordered.map((d) => (short ? WEEKDAY_NAMES[d]!.slice(0, 3) : WEEKDAY_NAMES[d]!)));
}

const shortDate = (date: string) => {
  const { m, d } = parts(date);
  return `${MONTH_NAMES[m - 1]!.slice(0, 3)} ${d}`;
};

/** "Every weekday", "Every 2 weeks on Mon, Wed and Fri", "Every month on the last Friday", … */
export function describeRepeat(rule: Repeat, start: string): string {
  const r = resolveRepeat(rule, start);
  let text: string;
  switch (r.freq) {
    case "daily":
      text = every(r.interval, "day");
      break;
    case "weekly": {
      const days = weekdaysCopy(r.weekdays!);
      if (r.interval === 1) text = days === "day" ? "Every day" : `Every ${days}`;
      else if (r.interval === 2 && r.weekdays!.length === 1) text = `Every other ${days}`;
      else text = `${every(r.interval, "week")} on ${days === "day" ? "every day" : days === "weekday" ? "weekdays" : days === "weekend" ? "weekends" : days}`;
      break;
    }
    case "monthly": {
      const when = r.ordinal
        ? `the ${ORDINAL_NAMES[r.ordinal.nth]} ${r.ordinal.weekday === null ? "day" : WEEKDAY_NAMES[r.ordinal.weekday]}`
        : `the ${list(r.monthDays!.map(ordinalSuffix))}`;
      text = `${every(r.interval, "month")} on ${when}`;
      break;
    }
    case "yearly":
      text = `${every(r.interval, "year")} on ${shortDate(start)}`;
      break;
  }
  return r.until ? `${text}, until ${shortDate(r.until)}` : text;
}
