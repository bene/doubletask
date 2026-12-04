import type { Me, PublicUser } from "@doubletask/shared";
import { get } from "./db.ts";

export interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  timezone: string;
  color: string;
  invite_code: string;
  buddy_id: string | null;
  paired_at: number | null;
  notify_start: number;
  notify_finish: number;
  notify_cheer: number;
  notify_reminder: number;
  /** The local date the user's days were last brought up to date for (see syncDays). */
  synced_on: string | null;
  created_at: number;
}

export const toPublicUser = (u: UserRow): PublicUser => ({
  id: u.id,
  name: u.name,
  timezone: u.timezone,
  color: u.color,
  createdAt: u.created_at,
});

export const getUser = (id: string) => get<UserRow>("SELECT * FROM users WHERE id = ?", id);

export async function getBuddy(user: UserRow) {
  return user.buddy_id ? getUser(user.buddy_id) : undefined;
}

export async function toMe(user: UserRow): Promise<Me> {
  const buddy = await getBuddy(user);
  return {
    ...toPublicUser(user),
    email: user.email,
    inviteCode: user.invite_code,
    prefs: {
      notifyStart: !!user.notify_start,
      notifyFinish: !!user.notify_finish,
      notifyCheer: !!user.notify_cheer,
      notifyReminder: !!user.notify_reminder,
    },
    buddy: buddy ? toPublicUser(buddy) : null,
    pairedAt: user.paired_at,
  };
}
