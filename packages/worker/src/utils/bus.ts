import type { ServerEvent } from "@doubletask/shared";
import type { EventStream } from "nitro/h3";

/** In-memory fan-out of server-sent events, keyed by user id. */
const streams = new Map<string, Set<EventStream>>();
const offlineTimers = new Map<string, ReturnType<typeof setTimeout>>();
const presenceListeners = new Set<(userId: string, online: boolean) => void>();

export const isOnline = (userId: string) => (streams.get(userId)?.size ?? 0) > 0;

export function onPresence(cb: (userId: string, online: boolean) => void) {
  presenceListeners.add(cb);
}

export function addStream(userId: string, stream: EventStream) {
  const wasOnline = isOnline(userId) || offlineTimers.has(userId);
  clearTimeout(offlineTimers.get(userId));
  offlineTimers.delete(userId);
  let set = streams.get(userId);
  if (!set) streams.set(userId, (set = new Set()));
  set.add(stream);
  if (!wasOnline) for (const cb of presenceListeners) cb(userId, true);

  stream.onClosed(() => {
    set.delete(stream);
    if (set.size > 0) return;
    streams.delete(userId);
    // Debounce so a page reload doesn't flash "offline" to the buddy.
    offlineTimers.set(
      userId,
      setTimeout(() => {
        offlineTimers.delete(userId);
        if (!isOnline(userId)) for (const cb of presenceListeners) cb(userId, false);
      }, 8000),
    );
  });
}

export function publish(userIds: (string | null | undefined)[], event: ServerEvent) {
  const data = JSON.stringify(event);
  for (const id of new Set(userIds)) {
    if (!id) continue;
    for (const stream of streams.get(id) ?? []) {
      stream.push({ event: "message", data }).catch(() => {});
    }
  }
}
