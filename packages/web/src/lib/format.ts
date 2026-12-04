const dayFormatters = new Map<string, Intl.DateTimeFormat>();

/** Format a calendar date string (YYYY-MM-DD) without time-zone drift. */
export function formatDate(date: string, options: Intl.DateTimeFormatOptions) {
  const key = JSON.stringify(options);
  let f = dayFormatters.get(key);
  if (!f) dayFormatters.set(key, (f = new Intl.DateTimeFormat(undefined, { ...options, timeZone: "UTC" })));
  return f.format(new Date(`${date}T12:00:00Z`));
}

export const formatLongDate = (date: string) => formatDate(date, { weekday: "long", month: "long", day: "numeric" });
export const formatShortDate = (date: string) => formatDate(date, { weekday: "short", month: "short", day: "numeric" });

/** Another day, seen from `from`: "yesterday", "Mon", "Nov 28". */
export function formatDayFrom(date: string, from: string) {
  const days = Math.round((Date.parse(`${from}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000);
  if (days === 1) return "yesterday";
  if (days === -1) return "tomorrow";
  if (Math.abs(days) < 7) return formatDate(date, { weekday: "short" });
  return formatDate(date, { month: "short", day: "numeric" });
}

/** Today and tomorrow by name, other days as "Mon, Dec 7". */
export function formatUpcoming(date: string, today: string) {
  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return formatShortDate(date);
}

export function formatTime(ts: number, timeZone?: string) {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", timeZone }).format(ts);
}

/** "1h 05m", "12m", "45s" */
export function formatDuration(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  if (m > 0) return `${m}m`;
  return `${total}s`;
}

/** Stopwatch style: "1:02:09" / "12:09" */
export function formatClock(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(h ? 2 : 1, "0");
  return `${h ? `${h}:` : ""}${mm}:${String(s).padStart(2, "0")}`;
}

/** "3h 12m" countdown with a coarse-to-fine resolution. */
export function formatCountdown(ms: number) {
  if (ms <= 0) return "now";
  const mins = Math.ceil(ms / 60000);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

export function relativeTime(ts: number, now = Date.now()) {
  const diff = (ts - now) / 1000;
  const abs = Math.abs(diff);
  if (abs < 45) return "just now";
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  return rtf.format(Math.round(diff / 86400), "day");
}

/** "online now", "last seen 5 minutes ago", "last seen yesterday"; "away" if we've never seen them. */
export function presenceLabel({ online, lastSeenAt }: { online: boolean; lastSeenAt: number | null }, now = Date.now()) {
  if (online) return "online now";
  if (lastSeenAt === null) return "away";
  return `last seen ${relativeTime(Math.min(lastSeenAt, now), now)}`;
}

export function greeting(hour = new Date().getHours()) {
  if (hour < 5) return "Burning the midnight oil";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
