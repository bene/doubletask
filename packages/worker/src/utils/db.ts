import { useDatabase } from "nitro/database";

const SCHEMA = /* sql */ `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  timezone TEXT NOT NULL,
  color TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  buddy_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  paired_at INTEGER,
  notify_start INTEGER NOT NULL DEFAULT 1,
  notify_finish INTEGER NOT NULL DEFAULT 1,
  notify_cheer INTEGER NOT NULL DEFAULT 1,
  notify_reminder INTEGER NOT NULL DEFAULT 1,
  synced_on TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

-- Repeating tasks. Occurrences are created as tasks for today and tomorrow;
-- materialized_through is the last day that has been considered, so an
-- occurrence someone removed doesn't come back.
CREATE TABLE IF NOT EXISTS task_series (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  rule TEXT NOT NULL,
  start_date TEXT NOT NULL,
  materialized_through TEXT NOT NULL,
  rule_set_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS task_series_user ON task_series (user_id);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'todo',
  position REAL NOT NULL,
  late INTEGER NOT NULL DEFAULT 0,
  series_id TEXT REFERENCES task_series(id) ON DELETE SET NULL,
  carried_from TEXT,
  carried_to TEXT,
  started_at INTEGER,
  completed_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS tasks_user_date ON tasks (user_id, date);

CREATE TABLE IF NOT EXISTS activity (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL,
  type TEXT NOT NULL,
  task_id TEXT,
  task_title TEXT,
  emoji TEXT,
  meta TEXT,
  created_at INTEGER NOT NULL,
  read_at INTEGER
);
CREATE INDEX IF NOT EXISTS activity_user ON activity (user_id, created_at);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS reminders_sent (
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  date TEXT NOT NULL,
  PRIMARY KEY (user_id, kind, date)
);

CREATE TABLE IF NOT EXISTS app_kv (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

/** Columns added after the first release, for databases created before them. */
const ADDED_COLUMNS: [table: string, column: string, definition: string][] = [
  ["users", "synced_on", "TEXT"],
  ["tasks", "series_id", "TEXT REFERENCES task_series(id) ON DELETE SET NULL"],
  ["tasks", "carried_from", "TEXT"],
  ["tasks", "carried_to", "TEXT"],
];

/** Indexes on added columns, created once those columns exist. */
const INDEXES = /* sql */ `
CREATE UNIQUE INDEX IF NOT EXISTS tasks_series_date ON tasks (series_id, date) WHERE series_id IS NOT NULL;
`;

let ready: Promise<void> | undefined;

/** Database handle with the schema guaranteed to exist. */
export async function db() {
  const database = useDatabase();
  ready ??= (async () => {
    await database.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    await database.exec(SCHEMA);
    for (const [table, column, definition] of ADDED_COLUMNS) {
      const columns = (await database.prepare(`PRAGMA table_info(${table})`).all()) as { name: string }[];
      if (!columns.some((c) => c.name === column)) await database.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
    await database.exec(INDEXES);
  })();
  await ready;
  return database;
}

export async function all<T>(sql: string, ...params: (string | number | null)[]) {
  return (await (await db()).prepare(sql).all(...params)) as T[];
}

export async function get<T>(sql: string, ...params: (string | number | null)[]) {
  return (await (await db()).prepare(sql).get(...params)) as T | undefined;
}

export async function run(sql: string, ...params: (string | number | null)[]) {
  return (await (await db()).prepare(sql).run(...params)) as { changes?: number | bigint };
}
