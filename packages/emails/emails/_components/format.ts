/** 1 → "an hour", 24 → "24 hours". */
export const hours = (n: number) => (n === 1 ? "an hour" : `${n} hours`);

/** "December 4, 2026 at 9:41 PM (Europe/Berlin)", in the recipient's time zone. */
export function dateTime(at: number, timezone: string) {
  const formatted = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeStyle: "short", timeZone: timezone }).format(at);
  return `${formatted} (${timezone.replaceAll("_", " ")})`;
}
