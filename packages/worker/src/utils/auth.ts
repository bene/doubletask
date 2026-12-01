import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { deleteCookie, getCookie, setCookie, type H3Event } from "nitro/h3";
import { get, run } from "./db.ts";
import { fail } from "./http.ts";
import type { UserRow } from "./users.ts";

const COOKIE = "dt_session";
const SESSION_TTL = 1000 * 60 * 60 * 24 * 180;

const scryptAsync = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => (err ? reject(err) : resolve(key))),
  );

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [, salt, hash] = stored.split("$");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const actual = await scryptAsync(password, Buffer.from(salt, "base64"));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("base64url");

export async function startSession(event: H3Event, userId: string) {
  const token = randomBytes(32).toString("base64url");
  const now = Date.now();
  await run(
    "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
    sha256(token), userId, now, now + SESSION_TTL,
  );
  setCookie(event, COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: event.url.protocol === "https:",
    path: "/",
    maxAge: SESSION_TTL / 1000,
  });
}

export async function endSession(event: H3Event) {
  const token = getCookie(event, COOKIE);
  if (token) await run("DELETE FROM sessions WHERE token_hash = ?", sha256(token));
  deleteCookie(event, COOKIE, { path: "/" });
}

export async function currentUser(event: H3Event): Promise<UserRow | undefined> {
  const cached = event.context.user as UserRow | undefined;
  if (cached) return cached;
  const token = getCookie(event, COOKIE);
  if (!token) return;
  const user = await get<UserRow>(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
    sha256(token), Date.now(),
  );
  if (user) event.context.user = user;
  return user;
}

export async function requireUser(event: H3Event): Promise<UserRow> {
  return (await currentUser(event)) ?? fail(401, "Please sign in to continue.");
}
