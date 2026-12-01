import { randomBytes, randomUUID } from "node:crypto";

export const newId = () => randomUUID();

// No 0/O/1/I/L so codes survive being read aloud or typed from a screenshot.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function newInviteCode(length = 6) {
  const bytes = randomBytes(length);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

export const AVATAR_COLORS = ["violet", "blue", "teal", "green", "amber", "orange", "rose", "pink"] as const;

export const randomColor = () => AVATAR_COLORS[randomBytes(1)[0]! % AVATAR_COLORS.length]!;
