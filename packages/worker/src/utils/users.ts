import type { Me, PublicUser } from "@doubletask/shared";
import { get } from "./db.ts";
import { mailEnabled } from "./mail.ts";

export interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  timezone: string;
  color: string;
  invite_code: string;
  buddy_id: string | null;
  paired_at: Date | null;
  notify_start: boolean;
  notify_finish: boolean;
  notify_cheer: boolean;
  notify_reminder: boolean;
  /** The local date the user's days were last brought up to date for (see syncDays). */
  synced_on: string | null;
  email_verified_at: Date | null;
  last_seen_at: Date | null;
  created_at: Date;
}

export const toPublicUser = (u: UserRow): PublicUser => ({
  id: u.id,
  name: u.name,
  timezone: u.timezone,
  color: u.color,
  createdAt: u.created_at.getTime(),
});

export const getUser = (id: string) => get<UserRow>("SELECT * FROM users WHERE id = $1", id);

export async function getBuddy(user: UserRow) {
  return user.buddy_id ? getUser(user.buddy_id) : undefined;
}

export async function toMe(user: UserRow): Promise<Me> {
  const buddy = await getBuddy(user);
  return {
    ...toPublicUser(user),
    email: user.email,
    emailVerified: !!user.email_verified_at || !mailEnabled(),
    inviteCode: user.invite_code,
    prefs: {
      notifyStart: user.notify_start,
      notifyFinish: user.notify_finish,
      notifyCheer: user.notify_cheer,
      notifyReminder: user.notify_reminder,
    },
    buddy: buddy ? toPublicUser(buddy) : null,
    pairedAt: user.paired_at?.getTime() ?? null,
  };
}
