/// <reference lib="webworker" />
import { Queue } from "workbox-background-sync";
import { clientsClaim } from "workbox-core";
import { ExpirationPlugin } from "workbox-expiration";
import { cleanupOutdatedCaches, precacheAndRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { CacheFirst, NetworkFirst } from "workbox-strategies";
import { LIMITS, type Overview } from "@doubletask/shared";
import type { PushPayload, SwMessage } from "./sw-messages";

declare const self: ServiceWorkerGlobalScope;

const API_CACHE = "api-v1";
const SHELL_CACHE = "shell-v1";

// ---------------------------------------------------------------------------
// App shell
// ---------------------------------------------------------------------------

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
clientsClaim();

// The HTML shell is rendered by the Nitro server (same document for every route),
// so cache it at install and serve navigations network-first with an offline fallback.
if (import.meta.env.PROD) {
  self.addEventListener("install", (event) => {
    event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.add("/")));
  });

  registerRoute(
    new NavigationRoute(
      async ({ request }) => {
        const cache = await caches.open(SHELL_CACHE);
        const fromNetwork = fetch(request).then(async (res) => {
          if (res.ok) await cache.put("/", res.clone());
          return res;
        });
        // Don't leave people staring at a blank screen on a flaky connection.
        const timeout = new Promise<undefined>((resolve) => setTimeout(resolve, 4000));
        try {
          const res = await Promise.race([fromNetwork, timeout]);
          if (res) return res;
        } catch {
          // offline — fall through to the cached shell
        }
        return (await cache.match("/")) ?? fromNetwork;
      },
      { denylist: [/^\/api\//] },
    ),
  );
}

registerRoute(
  ({ request, url }) => url.origin === self.location.origin && request.destination === "font",
  new CacheFirst({
    cacheName: "fonts",
    plugins: [new ExpirationPlugin({ maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 })],
  }),
);

// ---------------------------------------------------------------------------
// API: reads are network-first with an offline cache, writes are queued
// ---------------------------------------------------------------------------

registerRoute(
  ({ url, request }) =>
    url.origin === self.location.origin &&
    request.method === "GET" &&
    /^\/api\/(overview|me|history|day|activity|series)/.test(url.pathname),
  new NetworkFirst({
    cacheName: API_CACHE,
    networkTimeoutSeconds: 5,
    plugins: [new ExpirationPlugin({ maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 14 })],
  }),
);

const broadcast = async (message: SwMessage) => {
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const client of windows) client.postMessage(message);
};

let replaying: Promise<void> | null = null;
/** Goes up when the queue is cleared, so a replay under way stops and doesn't put back what it was sending. */
let generation = 0;

/** Replay queued writes in order. Shared by Background Sync and the page's "I'm online" message. */
function replay(queue: Queue) {
  replaying ??= (async () => {
    const started = generation;
    let entry;
    while (started === generation && (entry = await queue.shiftRequest())) {
      try {
        const res = await fetch(entry.request.clone());
        // 4xx means the server rejected it for good (e.g. plan locked) — drop it.
        if (res.status >= 500) throw new Error(`Server error ${res.status}`);
      } catch (error) {
        if (started === generation) await queue.unshiftRequest(entry);
        throw error;
      }
    }
    await broadcast({ type: "sync-complete" });
  })().finally(() => {
    replaying = null;
  });
  return replaying;
}

const mutationQueue = new Queue("mutations", {
  // Minutes: as long as the server still takes a change as made when it was.
  maxRetentionTime: 60 * 24 * LIMITS.offlineDays,
  onSync: ({ queue }) => replay(queue),
});

/** On sign-out: queued writes carry no account of their own, so they'd go out as whoever signs in next. */
async function clearQueue(queue: Queue) {
  generation++;
  while (await queue.shiftRequest()) {
    // dropped
  }
}

const isQueueable = (url: URL, method: string) =>
  url.origin === self.location.origin &&
  method !== "GET" &&
  (/^\/api\/tasks(\/|$)/.test(url.pathname) || url.pathname === "/api/cheer");

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (!isQueueable(url, event.request.method)) return;
  const backup = event.request.clone();
  event.respondWith(
    fetch(event.request).catch(async () => {
      await mutationQueue.pushRequest({ request: backup });
      await broadcast({ type: "queued" });
      return new Response(JSON.stringify({ queued: true }), {
        status: 202,
        headers: { "content-type": "application/json", "x-queued": "1" },
      });
    }),
  );
});

// ---------------------------------------------------------------------------
// Push notifications
// ---------------------------------------------------------------------------

const isSafari = /Safari/.test(self.navigator.userAgent) && !/Chrom(e|ium)|Edg/.test(self.navigator.userAgent);

self.addEventListener("push", (event) => {
  let payload: PushPayload;
  try {
    payload = event.data?.json() as PushPayload;
  } catch {
    payload = { title: "DoubleTask", body: event.data?.text() ?? "" };
  }
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const focused = windows.some((c) => c.focused && c.visibilityState === "visible");
      // The open app shows its own toast. Safari revokes subscriptions for silent pushes, so always show there.
      if (focused && !isSafari) {
        for (const client of windows) client.postMessage({ type: "push", payload } satisfies SwMessage);
        return;
      }
      await self.registration.showNotification(payload.title, {
        body: payload.body,
        icon: "/pwa-192x192.png",
        badge: "/badge-96x96.png",
        tag: payload.tag,
        data: { url: payload.url ?? "/", taskId: payload.taskId },
        // Not in every lib.dom version yet, but supported by Chromium & Firefox.
        ...({
          actions: payload.actions ?? [],
          renotify: payload.renotify ?? !!payload.tag,
          vibrate: [80, 40, 80],
          timestamp: Date.now(),
        } as NotificationOptions),
      });
    })(),
  );
});

async function focusOrOpen(url: string) {
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const client = windows.find((c) => new URL(c.url).origin === self.location.origin);
  if (client) {
    client.postMessage({ type: "navigate", url } satisfies SwMessage);
    return client.focus();
  }
  return self.clients.openWindow(url);
}

self.addEventListener("notificationclick", (event) => {
  const notification = event.notification;
  notification.close();
  const data = (notification.data ?? {}) as { url?: string; taskId?: string };

  if (event.action.startsWith("cheer:")) {
    const emoji = event.action.slice("cheer:".length);
    event.waitUntil(
      fetch("/api/cheer", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ emoji, taskId: data.taskId }),
      }).catch(() => undefined),
    );
    return;
  }
  event.waitUntil(focusOrOpen(data.url ?? "/"));
});

self.addEventListener("pushsubscriptionchange", (event) => {
  const e = event as Event & { oldSubscription?: PushSubscription; waitUntil(p: Promise<unknown>): void };
  e.waitUntil(
    (async () => {
      const { publicKey } = await (await fetch("/api/push/key")).json();
      const sub = await self.registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: publicKey,
      });
      await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
    })(),
  );
});

// ---------------------------------------------------------------------------
// Periodic background sync: keep data fresh and the app badge accurate
// ---------------------------------------------------------------------------

async function refreshInBackground() {
  const res = await fetch("/api/overview", { credentials: "same-origin" });
  if (!res.ok) return;
  const cache = await caches.open(API_CACHE);
  await cache.put("/api/overview", res.clone());
  const overview = (await res.json()) as Overview;
  const remaining = overview.me.today.tasks.filter((t) => t.status !== "done").length;
  const nav = self.navigator as WorkerNavigator & { setAppBadge?(n?: number): Promise<void>; clearAppBadge?(): Promise<void> };
  if (remaining > 0) await nav.setAppBadge?.(remaining);
  else await nav.clearAppBadge?.();
}

self.addEventListener("periodicsync" as keyof ServiceWorkerGlobalScopeEventMap, (event) => {
  const e = event as ExtendableEvent & { tag?: string };
  if (e.tag === "refresh-overview") e.waitUntil(refreshInBackground().catch(() => undefined));
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") void self.skipWaiting();
  if (event.data?.type === "CLEAR_API_CACHE") event.waitUntil(caches.delete(API_CACHE));
  if (event.data?.type === "REPLAY_QUEUE") event.waitUntil(replay(mutationQueue).catch(() => undefined));
  // The page waits for the answer, so it doesn't sign anyone in before the queue is empty.
  if (event.data?.type === "CLEAR_QUEUE") event.waitUntil(clearQueue(mutationQueue).finally(() => event.ports[0]?.postMessage("done")));
});
