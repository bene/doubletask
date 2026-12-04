import { hashToken, newToken } from "./auth.ts";
import { get, run } from "./db.ts";
import { getUser, type UserRow } from "./users.ts";

/** Also listed in the CHECK on email_tokens.purpose (db.ts). */
export type TokenPurpose = "verify_email" | "reset_password";

/** How long an emailed link works. */
export const TOKEN_HOURS: Record<TokenPurpose, number> = {
  verify_email: 24,
  reset_password: 1,
};

/** At most one email of a kind per minute, and five an hour, so nobody can flood an inbox. */
const COOLDOWN_MS = 60_000;
const PER_HOUR = 5;

/** Whether another email of this kind may go to this person now. */
export async function mayEmail(userId: string, purpose: TokenPurpose) {
  const now = Date.now();
  const recent = await get<{ n: number; last: Date | null }>(
    `SELECT COUNT(*) AS n, MAX(created_at) AS last FROM email_tokens
     WHERE user_id = $1 AND purpose = $2 AND created_at > $3`,
    userId, purpose, new Date(now - 3600_000),
  );
  if (!recent?.last) return true;
  return recent.n < PER_HOUR && now - recent.last.getTime() >= COOLDOWN_MS;
}

/** A token for a link to the user's current address. Earlier links keep working until they expire. */
export async function issueToken(user: UserRow, purpose: TokenPurpose) {
  const token = newToken();
  const now = new Date();
  await run("DELETE FROM email_tokens WHERE expires_at <= $1", now);
  await run(
    `INSERT INTO email_tokens (token_hash, user_id, purpose, email, created_at, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    hashToken(token), user.id, purpose, user.email, now, new Date(now.getTime() + TOKEN_HOURS[purpose] * 3600_000),
  );
  return token;
}

/** Who a link is for, while it works: it hasn't expired and the account still has the address it went to. */
export async function userForToken(token: unknown, purpose: TokenPurpose) {
  if (typeof token !== "string" || !token) return undefined;
  return get<UserRow>(
    `SELECT u.* FROM email_tokens t JOIN users u ON u.id = t.user_id
     WHERE t.token_hash = $1 AND t.purpose = $2 AND t.expires_at > $3 AND t.email = u.email`,
    hashToken(token), purpose, new Date(),
  );
}

/**
 * Use up a single-use link: like `userForToken`, but the token is deleted in the same statement,
 * so two requests can't both use it. The user's other links of this kind stop working too.
 */
export async function consumeToken(token: unknown, purpose: TokenPurpose) {
  if (typeof token !== "string" || !token) return undefined;
  const used = await get<{ user_id: string; email: string }>(
    "DELETE FROM email_tokens WHERE token_hash = $1 AND purpose = $2 AND expires_at > $3 RETURNING user_id, email",
    hashToken(token), purpose, new Date(),
  );
  if (!used) return undefined;
  await run("DELETE FROM email_tokens WHERE user_id = $1 AND purpose = $2", used.user_id, purpose);
  const user = await getUser(used.user_id);
  return user?.email === used.email ? user : undefined;
}
