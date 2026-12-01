import { defineHandler, EventStream } from "nitro/h3";
import { requireUser } from "../utils/auth.ts";
import { addStream, onPresence, publish } from "../utils/bus.ts";
import { getUser } from "../utils/users.ts";

let presenceWired = false;

/** Server-sent events: live task updates, buddy activity and presence. */
export default defineHandler(async (event) => {
  const user = await requireUser(event);
  if (!presenceWired) {
    presenceWired = true;
    onPresence(async (userId, online) => {
      const u = await getUser(userId);
      if (u?.buddy_id) publish([u.buddy_id], { type: "presence", userId, online });
    });
  }

  const stream = new EventStream(event);
  const heartbeat = setInterval(() => stream.pushComment("ping").catch(() => {}), 25_000);
  stream.onClosed(() => clearInterval(heartbeat));
  addStream(user.id, stream);
  // Not awaited: writes only resolve once the client reads, which needs the response returned first.
  stream.push({ event: "message", data: JSON.stringify({ type: "hello", userId: user.id }) }).catch(() => {});
  return stream;
});
