import { defineHandler } from "nitro";
import { requireUser } from "../../utils/auth.ts";
import { publish } from "../../utils/bus.ts";
import { run } from "../../utils/db.ts";
import { notify } from "../../utils/notify.ts";
import { toMe } from "../../utils/users.ts";

export default defineHandler(async (event) => {
  const user = await requireUser(event);
  const buddyId = user.buddy_id;
  if (buddyId) {
    await run("UPDATE users SET buddy_id = NULL, paired_at = NULL WHERE id IN ($1, $2)", user.id, buddyId);
    await notify(user, buddyId, { type: "unpaired" });
    publish([user.id, buddyId], { type: "buddy" });
  }
  user.buddy_id = null;
  user.paired_at = null;
  return toMe(user);
});
