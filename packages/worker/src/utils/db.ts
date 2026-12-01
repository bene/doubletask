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
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'todo',
  position REAL NOT NULL,
  late INTEGER NOT NULL DEFAULT 0,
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

let ready: Promise<void> | undefined;

/** Database handle with the schema guaranteed to exist. */
export async function db() {
  const database = useDatabase();
  ready ??= (async () => {
    await database.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    await database.exec(SCHEMA);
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
