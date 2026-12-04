import { defineHandler, EventStream } from "nitro/h3";
import { requireUser } from "../utils/auth.ts";
import { addStream, onPresence, publish } from "../utils/bus.ts";
import { run } from "../utils/db.ts";
import { getUser } from "../utils/users.ts";

let presenceWired = false;

/** Server-sent events: live task updates, buddy activity and presence. */
export default defineHandler(async (event) => {
  const user = await requireUser(event);
  if (!presenceWired) {
    presenceWired = true;
    onPresence(async (userId, online, at) => {
      // Also written on coming online, so the time is close even if the server stops without seeing them leave.
      await run("UPDATE users SET last_seen_at = $2 WHERE id = $1", userId, new Date(at)).catch((err) =>
        console.warn("[presence] Couldn't save last seen time:", err),
      );
      const u = await getUser(userId);
      if (u?.buddy_id) publish([u.buddy_id], { type: "presence", userId, online, lastSeenAt: at });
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
