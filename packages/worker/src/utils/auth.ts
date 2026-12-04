import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { deleteCookie, getCookie, getQuery, setCookie, type H3Event } from "nitro/h3";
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

/** A random token for a session or an emailed link. */
export const newToken = () => randomBytes(32).toString("base64url");

/** Tokens are stored hashed, so a leaked database doesn't hand out sessions or links. */
export const hashToken = (token: string) => createHash("sha256").update(token).digest("base64url");

/** The native apps can't rely on cookies (different origin), so they send a bearer token instead. */
const isNativeClient = (event: H3Event) => event.req.headers.get("x-doubletask-client") === "native";

function sessionToken(event: H3Event): string | undefined {
  const cookie = getCookie(event, COOKIE);
  if (cookie) return cookie;
  const bearer = event.req.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if (bearer) return bearer;
  // EventSource can't set headers, so the live stream accepts the token as a query parameter.
  if (event.url.pathname === "/api/events") {
    const { token } = getQuery(event);
    if (typeof token === "string" && token) return token;
  }
  return undefined;
}

export async function startSession(event: H3Event, userId: string) {
  const token = newToken();
  const now = Date.now();
  await run(
    "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES ($1, $2, $3, $4)",
    hashToken(token), userId, new Date(now), new Date(now + SESSION_TTL),
  );
  setCookie(event, COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: event.url.protocol === "https:",
    path: "/",
    maxAge: SESSION_TTL / 1000,
  });
  if (isNativeClient(event)) event.res.headers.set("x-session-token", token);
}

export async function endSession(event: H3Event) {
  const token = sessionToken(event);
  if (token) await run("DELETE FROM sessions WHERE token_hash = $1", hashToken(token));
  deleteCookie(event, COOKIE, { path: "/" });
}

/** Sign someone out on every device, e.g. after their password changed. */
export async function endAllSessions(userId: string) {
  await run("DELETE FROM sessions WHERE user_id = $1", userId);
}

export async function currentUser(event: H3Event): Promise<UserRow | undefined> {
  const cached = event.context.user as UserRow | undefined;
  if (cached) return cached;
  const token = sessionToken(event);
  if (!token) return;
  const user = await get<UserRow>(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > $2`,
    hashToken(token), new Date(),
  );
  if (user) event.context.user = user;
  return user;
}

export async function requireUser(event: H3Event): Promise<UserRow> {
  return (await currentUser(event)) ?? fail(401, "Please sign in to continue.");
}
