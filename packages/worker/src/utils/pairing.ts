import { publish } from "./bus.ts";
import { run } from "./db.ts";
import { fail } from "./http.ts";
import { notify } from "./notify.ts";
import type { UserRow } from "./users.ts";

export async function pairUsers(a: UserRow, b: UserRow) {
  if (a.id === b.id) fail(400, "That's your own code — share it with your buddy instead.");
  if (a.buddy_id) fail(409, "You already have a buddy.");
  if (b.buddy_id) fail(409, `${b.name} is already paired with someone else.`);
  const now = new Date();
  // If either side got paired in the meantime, this changes fewer than two rows, or fails
  // as a whole because buddy_id is unique.
  let paired = 0;
  try {
    paired = await run(
      "UPDATE users SET buddy_id = CASE id WHEN $1 THEN $2 ELSE $1 END, paired_at = $3 WHERE id IN ($1, $2) AND buddy_id IS NULL",
      a.id, b.id, now,
    );
  } catch (err) {
    if ((err as { code?: string }).code !== "23505") throw err; // unique_violation
  }
  if (paired !== 2) fail(409, "Pairing failed — one of you is already paired.");
  a.buddy_id = b.id;
  a.paired_at = now;
  b.buddy_id = a.id;
  b.paired_at = now;
  publish([a.id, b.id], { type: "buddy" });
  await notify(a, b.id, { type: "paired" });
  await notify(b, a.id, { type: "paired" });
}

/** End `user`'s pairing, if they have one, and tell the buddy. */
export async function unpairUser(user: UserRow) {
  const buddyId = user.buddy_id;
  if (buddyId) {
    await run("UPDATE users SET buddy_id = NULL, paired_at = NULL WHERE id IN ($1, $2)", user.id, buddyId);
    await notify(user, buddyId, { type: "unpaired" });
    publish([user.id, buddyId], { type: "buddy" });
  }
  user.buddy_id = null;
  user.paired_at = null;
}
