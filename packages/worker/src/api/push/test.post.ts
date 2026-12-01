import { defineHandler } from "nitro";
import { requireUser } from "../../utils/auth.ts";
import { sendPush } from "../../utils/push.ts";

export default defineHandler(async (event) => {
  const user = await requireUser(event);
  await sendPush(user.id, {
    title: "Notifications are on 🎉",
    body: "You'll hear from us when your buddy starts or finishes a task.",
    tag: "test",
    url: "/settings",
  });
  return { ok: true };
});
