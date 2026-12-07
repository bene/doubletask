import { defineHandler } from "nitro";
import { requireUser } from "../../utils/auth.ts";
import { unpairUser } from "../../utils/pairing.ts";
import { toMe } from "../../utils/users.ts";

export default defineHandler(async (event) => {
  const user = await requireUser(event);
  await unpairUser(user);
  return toMe(user);
});
