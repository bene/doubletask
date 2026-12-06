/**
 * Demo data for the screenshots, written straight into a PGlite database that the server has
 * created (its schema) but isn't running on. Maya and Leo have been buddies for seven months:
 * a history with streaks, today half done with both of them working on something, tomorrow
 * planned, and a feed of Leo's activity. A third account has no buddy yet, for the pairing screen.
 */
import { PGlite } from "@electric-sql/pglite";
import { createHash, randomBytes } from "node:crypto";

/** The Mac's, which the Simulator shares: the app's days and the status bar clock agree. */
export const TIMEZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const HISTORY_DAYS = 200;

export interface SeedResult {
  /** Session tokens, for the app's `DOUBLETASK_TOKEN`. */
  tokens: { maya: string; leo: string; solo: string };
}

// Dates are days on the users' calendar ("YYYY-MM-DD"), as in the database.
const dayIn = (instant: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE }).format(instant);
const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();

/** The instant it's `hours` o'clock on `date` in TIMEZONE. */
function at(date: string, hours: number) {
  const guess = new Date(`${date}T00:00:00Z`).getTime() + hours * 3_600_000;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIMEZONE, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(new Date(guess));
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const shown = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return new Date(guess - (shown - guess));
}

/** Seeded, so every run makes the same history. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MAYA_TASKS = [
  "Morning run", "Inbox zero", "Review pull requests", "Call mom", "Yoga class", "Read 20 pages", "Meal prep",
  "Update the budget", "Write blog post", "Laundry", "Book club notes", "Water the balcony plants", "Plan sprint",
  "Spanish practice", "Clean the kitchen", "Reply to Anna's email", "Pay the electricity bill", "Sketch app ideas",
];
const LEO_TASKS = [
  "Gym", "Edit a chapter", "Send invoices", "Practice guitar", "Grocery run", "Call grandma", "Fix the bike",
  "Write 500 words", "Clean the desk", "Walk the dog", "Answer reader mail", "Research for chapter 5", "Stretching",
  "Vacuum", "Pay rent", "Take out recycling",
];

export async function seed(dataDir: string, now = new Date()): Promise<SeedResult> {
  const db = new PGlite(dataDir);
  const today = dayIn(now);
  const tomorrow = addDays(today, 1);
  const yesterday = addDays(today, -1);
  // The day started at 7 AM, or at midnight when it's not 8 yet.
  const dayStart = (now >= at(today, 8) ? at(today, 7) : at(today, 0)).getTime();
  /** A moment `fraction` of the way through the day so far: always today, also early in the morning. */
  const earlierToday = (fraction: number) => new Date(dayStart + (now.getTime() - dayStart) * fraction);
  const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000);

  const exists = await db.query("SELECT 1 FROM information_schema.tables WHERE table_name = 'users'");
  if (!exists.rows.length) throw new Error(`No DoubleTask database in ${dataDir}: start the server on it once first.`);
  await db.exec("TRUNCATE users CASCADE");

  // Accounts. Their password is unusable: the app signs in with the session token.
  const since = new Date(now.getTime() - (HISTORY_DAYS + 5) * 86_400_000);
  const ids = { maya: crypto.randomUUID(), leo: crypto.randomUUID(), solo: crypto.randomUUID() };
  const user = (id: string, email: string, name: string, color: string, code: string) =>
    db.query(
      `INSERT INTO users (id, email, name, password_hash, timezone, color, invite_code, synced_on, email_verified_at, last_seen_at, created_at)
       VALUES ($1, $2, $3, '!', $4, $5, $6, $7, $8, $9, $8)`,
      [id, email, name, TIMEZONE, color, code, today, since, now],
    );
  await user(ids.maya, "maya@example.com", "Maya Chen", "violet", "MAYA42");
  await user(ids.leo, "leo@example.com", "Leo Brandt", "orange", "LEO7KQ");
  await user(ids.solo, "sam@example.com", "Sam Rivera", "teal", "K7Q2MX");
  await db.query("UPDATE users SET buddy_id = $1, paired_at = $3 WHERE id = $2", [ids.leo, ids.maya, since]);
  await db.query("UPDATE users SET buddy_id = $1, paired_at = $3 WHERE id = $2", [ids.maya, ids.leo, since]);

  const tokens = { maya: "", leo: "", solo: "" };
  for (const key of ["maya", "leo", "solo"] as const) {
    tokens[key] = randomBytes(32).toString("base64url");
    await db.query("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES ($1, $2, $3, $4)", [
      createHash("sha256").update(tokens[key]).digest("base64url"), ids[key], now, new Date(now.getTime() + 30 * 86_400_000),
    ]);
  }

  // A daily repeat for Maya, shown on the Plan page.
  const spanish = crypto.randomUUID();
  await db.query(
    `INSERT INTO task_series (id, user_id, title, rule, start_date, materialized_through, rule_set_at, created_at)
     VALUES ($1, $2, 'Spanish practice', $3, $4, $5, $6, $6)`,
    [spanish, ids.maya, JSON.stringify({ freq: "daily", interval: 1 }), addDays(today, -40), tomorrow, at(addDays(today, -41), 20)],
  );

  interface Task {
    title: string;
    status?: "todo" | "doing" | "done";
    startedAt?: Date;
    completedAt?: Date;
    series?: string;
  }
  const insertTasks = async (userId: string, date: string, tasks: Task[]) => {
    for (const [i, t] of tasks.entries()) {
      const createdAt = at(addDays(date, -1), 19 + i * 0.1);
      await db.query(
        `INSERT INTO tasks (id, user_id, date, title, status, position, series_id, started_at, completed_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10)`,
        [crypto.randomUUID(), userId, date, t.title, t.status ?? "todo", i + 1, t.series ?? null, t.startedAt ?? null, t.completedAt ?? null, createdAt],
      );
    }
  };

  // History: mostly perfect days, some near misses, a few days off. The last days before today
  // are all perfect: Maya's streak is 26 days, Leo's and the duo streak 19.
  const history = async (userId: string, titles: string[], streak: number, longestRun: [number, number] | null, seed: number) => {
    const rand = random(seed);
    for (let back = HISTORY_DAYS; back >= 1; back--) {
      const date = addDays(today, -back);
      const weekend = [0, 6].includes(weekday(date));
      const r = rand();
      const count = weekend ? 2 + Math.floor(rand() * 2) : 3 + Math.floor(rand() * 4);
      let perfect: boolean;
      if (back <= streak) perfect = true;
      else if (back === streak + 1) perfect = false;
      else if (longestRun && back >= longestRun[0] && back <= longestRun[1]) perfect = true;
      else if (r < 0.06) continue; // a day off: nothing planned
      else perfect = r > 0.4;
      // Near misses range from one task short to only a third done, for the heatmap's shades.
      const done = perfect ? count : Math.min(count - 1, Math.floor(count * (0.3 + rand() * 0.6)));
      const offset = Math.floor(rand() * titles.length);
      await insertTasks(userId, date, Array.from({ length: count }, (_, i) => ({
        title: titles[(offset + i) % titles.length]!,
        status: i < done ? "done" : "todo",
        completedAt: i < done ? at(date, 8 + (i * 12) / count) : undefined,
        // Unfinished ones were carried over already, so the server leaves them be.
      })));
      if (done < count) {
        await db.query("UPDATE tasks SET carried_to = $1 WHERE user_id = $2 AND date = $3 AND status != 'done'", [addDays(date, 1), userId, date]);
      }
    }
  };
  await history(ids.maya, MAYA_TASKS, 26, [110, 150], 7);
  await history(ids.leo, LEO_TASKS, 19, [60, 82], 11);

  // Today: half done, and both of them are working on something.
  await insertTasks(ids.maya, today, [
    { title: "Morning run", status: "done", completedAt: earlierToday(0.1) },
    { title: "Reply to Anna's email", status: "done", completedAt: earlierToday(0.25) },
    { title: "Book a dentist appointment", status: "done", completedAt: earlierToday(0.45) },
    { title: "Finish the pitch deck", status: "doing", startedAt: minutesAgo(23) },
    { title: "Spanish practice", series: spanish },
    { title: "Groceries for the week" },
  ]);
  await insertTasks(ids.leo, today, [
    { title: "Leg day at the gym", status: "done", completedAt: earlierToday(0.15) },
    { title: "Pay rent", status: "done", completedAt: earlierToday(0.4) },
    { title: "Water the plants", status: "done", completedAt: earlierToday(0.8) },
    { title: "Edit chapter 3", status: "doing", startedAt: minutesAgo(47) },
    { title: "Call grandma" },
  ]);

  // Tomorrow, planned before the 10 PM lock.
  await insertTasks(ids.maya, tomorrow, [
    { title: "Team standup notes" },
    { title: "Spanish practice", series: spanish },
    { title: "Pick up the dry cleaning" },
    { title: "Draft the newsletter" },
  ]);
  await insertTasks(ids.leo, tomorrow, [
    { title: "Send invoice to Kim" },
    { title: "Edit chapter 4" },
    { title: "Run 5K" },
  ]);

  // Leo's activity, as Maya sees it.
  const activity = async (type: string, createdAt: Date, read: boolean, extra: { taskTitle?: string; emoji?: string; meta?: object; date?: string } = {}) => {
    await db.query(
      `INSERT INTO activity (id, user_id, actor_id, type, date, task_title, emoji, meta, created_at, read_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [crypto.randomUUID(), ids.maya, ids.leo, type, extra.date ?? null, extra.taskTitle ?? null, extra.emoji ?? null,
        extra.meta ? JSON.stringify(extra.meta) : null, createdAt, read ? createdAt : null],
    );
  };
  await activity("task_finished", at(yesterday, 15.2), true, { taskTitle: "Research for chapter 5", meta: { done: 3, total: 5 } });
  await activity("task_finished", at(yesterday, 18.7), true, { taskTitle: "Practice guitar", meta: { done: 4, total: 5 } });
  await activity("all_done", at(yesterday, 21.2), true, { date: yesterday, meta: { streak: 18 } });
  await activity("task_finished", earlierToday(0.15), true, { taskTitle: "Leg day at the gym", meta: { done: 1, total: 5 } });
  await activity("cheer", earlierToday(0.27), true, { emoji: "👏", taskTitle: "Reply to Anna's email" });
  await activity("task_finished", earlierToday(0.4), true, { taskTitle: "Pay rent", meta: { done: 2, total: 5 } });
  await activity("task_finished", earlierToday(0.8), false, { taskTitle: "Water the plants", meta: { done: 3, total: 5 } });
  await activity("task_started", minutesAgo(47), false, { taskTitle: "Edit chapter 3" });
  await activity("cheer", minutesAgo(21), false, { emoji: "💪", taskTitle: "Finish the pitch deck" });

  await db.close();
  return { tokens };
}
