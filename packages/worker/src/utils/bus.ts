import type { ServerEvent } from "@doubletask/shared";
import type { EventStream } from "nitro/h3";

/** `at`: when they came online, or when their last connection closed. */
type PresenceListener = (userId: string, online: boolean, at: number) => void;

/** In-memory fan-out of server-sent events, keyed by user id. */
const streams = new Map<string, Set<EventStream>>();
const offlineTimers = new Map<string, ReturnType<typeof setTimeout>>();
const presenceListeners = new Set<PresenceListener>();

/** Also true for a few seconds after the last connection closed, in case it was only a reload. */
export const isOnline = (userId: string) => (streams.get(userId)?.size ?? 0) > 0 || offlineTimers.has(userId);

export function onPresence(cb: PresenceListener) {
  presenceListeners.add(cb);
}

export function addStream(userId: string, stream: EventStream) {
  const wasOnline = isOnline(userId);
  clearTimeout(offlineTimers.get(userId));
  offlineTimers.delete(userId);
  let set = streams.get(userId);
  if (!set) streams.set(userId, (set = new Set()));
  set.add(stream);
  if (!wasOnline) for (const cb of presenceListeners) cb(userId, true, Date.now());

  stream.onClosed(() => {
    set.delete(stream);
    if (set.size > 0) return;
    streams.delete(userId);
    const closedAt = Date.now();
    // Debounce so a page reload doesn't flash "offline" to the buddy.
    offlineTimers.set(
      userId,
      setTimeout(() => {
        offlineTimers.delete(userId);
        if (!isOnline(userId)) for (const cb of presenceListeners) cb(userId, false, closedAt);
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
