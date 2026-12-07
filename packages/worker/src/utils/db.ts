import { PGlite, types as pgliteTypes } from "@electric-sql/pglite";
import { useRuntimeConfig } from "nitro/runtime-config";
import { mkdirSync } from "node:fs";
import pg from "pg";

const SCHEMA = /* sql */ `
-- DATE columns are days on someone's calendar (in their users.timezone); TIMESTAMPTZ columns are instants.

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  -- Stored lowercased.
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  timezone TEXT NOT NULL,
  color TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  -- Buddies point at each other, so nobody can be the buddy of two people.
  buddy_id UUID UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  paired_at TIMESTAMPTZ,
  notify_start BOOLEAN NOT NULL DEFAULT TRUE,
  notify_finish BOOLEAN NOT NULL DEFAULT TRUE,
  notify_cheer BOOLEAN NOT NULL DEFAULT TRUE,
  notify_reminder BOOLEAN NOT NULL DEFAULT TRUE,
  synced_on DATE,
  -- When the address was confirmed through an emailed link.
  email_verified_at TIMESTAMPTZ,
  -- When the user last had the app open (see utils/bus.ts).
  last_seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL,
  CHECK (buddy_id <> id)
);
-- For databases created before email verification.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;
-- For databases created before last-seen times.
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);

-- Tokens in emailed links. Like sessions, only a hash is stored. A token only works for
-- the address it was sent to.
CREATE TABLE IF NOT EXISTS email_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
  email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS email_tokens_user ON email_tokens (user_id, purpose, created_at);

-- Repeating tasks. Occurrences are created as tasks for today and tomorrow;
-- materialized_through is the last day that has been considered, so an
-- occurrence someone removed doesn't come back.
CREATE TABLE IF NOT EXISTS task_series (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  rule JSONB NOT NULL,
  start_date DATE NOT NULL,
  materialized_through DATE NOT NULL,
  rule_set_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS task_series_user ON task_series (user_id);

CREATE TABLE IF NOT EXISTS tasks (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'done')),
  position INTEGER NOT NULL,
  late BOOLEAN NOT NULL DEFAULT FALSE,
  -- When the repeating task is deleted, its tasks stay as one-offs.
  series_id UUID REFERENCES task_series(id) ON DELETE SET NULL,
  carried_from DATE,
  carried_to DATE,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS tasks_user_date ON tasks (user_id, date);
CREATE UNIQUE INDEX IF NOT EXISTS tasks_series_date ON tasks (series_id, date) WHERE series_id IS NOT NULL;

-- The feed: user_id is who it's for, actor_id who did it.
CREATE TABLE IF NOT EXISTS activity (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('task_started', 'task_finished', 'all_done', 'cheer', 'nudge', 'paired', 'unpaired')),
  task_id UUID REFERENCES tasks(id) ON DELETE SET NULL,
  -- all_done: the actor's day that got finished.
  date DATE,
  task_title TEXT,
  emoji TEXT,
  meta JSONB,
  created_at TIMESTAMPTZ NOT NULL,
  read_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS activity_user ON activity (user_id, created_at);
CREATE INDEX IF NOT EXISTS activity_task ON activity (task_id);
-- So toggling a task back and forth doesn't notify the buddy again (see notify):
-- one task_started and one task_finished per task, and one all_done per day.
CREATE UNIQUE INDEX IF NOT EXISTS activity_once_per_task ON activity (user_id, type, task_id)
  WHERE type IN ('task_started', 'task_finished');
CREATE UNIQUE INDEX IF NOT EXISTS activity_once_per_day ON activity (user_id, date) WHERE type = 'all_done';

-- Browsers with Web Push turned on. Like iPhones (apns_devices), a browser gets pushes only while the
-- session that registered it lasts, so signing out, also elsewhere or by resetting the password, stops them.
CREATE TABLE IF NOT EXISTS push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_hash TEXT NOT NULL REFERENCES sessions(token_hash) ON DELETE CASCADE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS push_subscriptions_user ON push_subscriptions (user_id);
-- For databases from before subscriptions belonged to a session. Older ones can't be matched to one, so
-- they go: each browser registers its subscription again the next time it opens the app signed in.
ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS session_hash TEXT REFERENCES sessions(token_hash) ON DELETE CASCADE;
DELETE FROM push_subscriptions WHERE session_hash IS NULL;
ALTER TABLE push_subscriptions ALTER COLUMN session_hash SET NOT NULL;

-- iPhones running the native app (see utils/apns.ts). A device gets pushes only while the session
-- that registered it lasts, so signing out anywhere, or a password reset, stops them.
CREATE TABLE IF NOT EXISTS apns_devices (
  token TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_hash TEXT NOT NULL REFERENCES sessions(token_hash) ON DELETE CASCADE,
  -- Debug builds get their pushes through the APNs sandbox.
  sandbox BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS apns_devices_user ON apns_devices (user_id);

CREATE TABLE IF NOT EXISTS reminders_sent (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('plan', 'nudge')),
  date DATE NOT NULL,
  PRIMARY KEY (user_id, kind, date)
);

CREATE TABLE IF NOT EXISTS app_kv (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL
);
`;

/** A value for a `$1`, `$2`, … placeholder: a DATE as "YYYY-MM-DD", a TIMESTAMPTZ as a Date, JSONB as JSON text. */
export type Param = string | number | boolean | null | Date | string[];

interface Driver {
  /** Run one statement. `rowCount` is how many rows it returned or changed. */
  query<T>(sql: string, params?: Param[]): Promise<{ rows: T[]; rowCount: number }>;
  /** Run several statements at once, without parameters, in one transaction. */
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

// Rows come back with TIMESTAMPTZ as Date, JSONB parsed and UUID as a string. Two types get their
// own parser: COUNT(*) is a BIGINT, read as a number (pg would make it a string), and a DATE stays
// the "YYYY-MM-DD" string the app works with (both drivers would make it a Date at midnight).
const keepDate = (date: string) => date;

/** Embedded Postgres, compiled to WebAssembly and stored in a local directory. */
function pglite(dataDir: string): Driver {
  // PGlite creates its data directory, but not the ones above it.
  mkdirSync(dataDir, { recursive: true });
  const db = new PGlite(dataDir, { parsers: { [pgliteTypes.INT8]: Number, [pgliteTypes.DATE]: keepDate } });
  return {
    async query<T>(sql: string, params?: Param[]) {
      const { rows, rowCount } = await db.query<T>(sql, params);
      return { rows, rowCount: rowCount ?? 0 };
    },
    async exec(sql) {
      await db.exec(sql);
    },
    close: () => db.close(),
  };
}

/** A Postgres server, through a connection pool. */
function postgres(connectionString: string): Driver {
  const types = new pg.TypeOverrides();
  types.setTypeParser(pg.types.builtins.INT8, Number);
  types.setTypeParser(pg.types.builtins.DATE, keepDate);
  const pool = new pg.Pool({ connectionString, types });
  // pg reports an idle connection dropping (say, the server restarted) as an "error" event, which is an
  // uncaught error without a listener. The pool replaces the connection on the next query.
  pool.on("error", (err) => console.warn("[db] Lost an idle Postgres connection:", err.message));
  return {
    async query<T>(sql: string, params?: Param[]) {
      const { rows, rowCount } = await pool.query(sql, params);
      return { rows: rows as T[], rowCount: rowCount ?? 0 };
    },
    async exec(sql) {
      await pool.query(sql);
    },
    close: () => pool.end(),
  };
}

/** Postgres at DATABASE_URL, or PGlite in a local directory. */
function connect(): Driver {
  const url = process.env.DATABASE_URL;
  if (url) {
    console.info("[db] Using Postgres at DATABASE_URL");
    return postgres(url);
  }
  const { pgliteDir } = useRuntimeConfig();
  console.info(`[db] Using PGlite in ${pgliteDir}`);
  return pglite(pgliteDir);
}

// The connection is kept outside this module: in dev, editing server code re-evaluates
// it, and a second PGlite must never open the same data directory.
const shared = globalThis as { doubletaskDb?: Driver };

let ready: Promise<Driver> | undefined;

/** The database, with the schema in place. */
function db() {
  ready ??= (async () => {
    const driver = (shared.doubletaskDb ??= connect());
    await driver.exec(SCHEMA);
    return driver;
  })().catch((err) => {
    // Try again with the next query, e.g. once Postgres is reachable.
    ready = undefined;
    throw err;
  });
  return ready;
}

export async function all<T>(sql: string, ...params: Param[]) {
  return (await (await db()).query<T>(sql, params)).rows;
}

export async function get<T>(sql: string, ...params: Param[]) {
  return (await all<T>(sql, ...params))[0] as T | undefined;
}

/** Run a statement and return how many rows it changed. */
export async function run(sql: string, ...params: Param[]) {
  return (await (await db()).query(sql, params)).rowCount;
}

/** Close the connection (PGlite writes everything out and shuts down cleanly). */
export async function closeDatabase() {
  const driver = shared.doubletaskDb;
  shared.doubletaskDb = undefined;
  ready = undefined;
  await driver?.close();
}
