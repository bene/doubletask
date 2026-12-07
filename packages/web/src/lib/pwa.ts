import { useSyncExternalStore } from "react";
import { api } from "./api";

// ---------------------------------------------------------------------------
// Install prompt (captured as early as possible — see main.tsx)
// ---------------------------------------------------------------------------

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const installListeners = new Set<() => void>();
const emitInstall = () => installListeners.forEach((l) => l());

export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  window.matchMedia("(display-mode: window-controls-overlay)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export function captureInstallPrompt() {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    emitInstall();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    emitInstall();
  });
}

export function useInstallPrompt() {
  const canPrompt = useSyncExternalStore(
    (cb) => {
      installListeners.add(cb);
      return () => installListeners.delete(cb);
    },
    () => deferredPrompt !== null,
  );
  return {
    canPrompt,
    installed: isStandalone(),
    /** iOS has no prompt — people install via Share → Add to Home Screen. */
    needsManualInstall: !canPrompt && !isStandalone() && isIOS(),
    async install() {
      if (!deferredPrompt) return false;
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      deferredPrompt = null;
      emitInstall();
      return outcome === "accepted";
    },
  };
}

// ---------------------------------------------------------------------------
// Push notifications
// ---------------------------------------------------------------------------

export type PushState = "unsupported" | "denied" | "default" | "subscribed" | "unsubscribed" | "needs-install";

export async function getPushState(): Promise<PushState> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    // iOS only exposes Web Push to installed apps.
    return isIOS() && !isStandalone() ? "needs-install" : "unsupported";
  }
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) return "subscribed";
  return Notification.permission === "granted" ? "unsubscribed" : "default";
}

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export async function enablePush(): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "default";
  const reg = await navigator.serviceWorker.ready;
  const { publicKey } = await api<{ publicKey: string }>("/push/key");
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }
  await api("/push/subscribe", { body: sub.toJSON() });
  void registerPeriodicSync();
  return "subscribed";
}

/**
 * Hands this browser's push subscription, if it has one, to the session that's signed in now, as the iOS app
 * does with its device token. The server drops it when that session ends, so after signing in again (or
 * as someone else) it has to hear about it anew. Turning push off removes the subscription, so this never
 * turns it back on.
 */
export async function syncPush() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) await api("/push/subscribe", { body: sub.toJSON() });
}

export async function disablePush(): Promise<PushState> {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await api("/push/unsubscribe", { body: { endpoint: sub.endpoint } }).catch(() => undefined);
    await sub.unsubscribe();
  }
  return "unsubscribed";
}

// ---------------------------------------------------------------------------
// Badging, periodic sync, storage, sharing, haptics
// ---------------------------------------------------------------------------

export function setAppBadge(count: number) {
  const nav = navigator as Navigator & { setAppBadge?(n?: number): Promise<void>; clearAppBadge?(): Promise<void> };
  if (count > 0) nav.setAppBadge?.(count).catch(() => undefined);
  else nav.clearAppBadge?.().catch(() => undefined);
}

export async function registerPeriodicSync() {
  try {
    const reg = (await navigator.serviceWorker?.ready) as ServiceWorkerRegistration & {
      periodicSync?: { register(tag: string, opts: { minInterval: number }): Promise<void> };
    };
    if (!reg?.periodicSync) return false;
    const status = await navigator.permissions.query({ name: "periodic-background-sync" as PermissionName });
    if (status.state !== "granted") return false;
    await reg.periodicSync.register("refresh-overview", { minInterval: 60 * 60 * 1000 });
    return true;
  } catch {
    return false;
  }
}

/** Ask the browser not to evict our offline data. */
export async function persistStorage() {
  try {
    return (await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.()) || false;
  } catch {
    return false;
  }
}

export async function shareOrCopy(data: { title: string; text: string; url: string }) {
  if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
    try {
      await navigator.share(data);
      return "shared" as const;
    } catch (err) {
      if ((err as DOMException).name === "AbortError") return "cancelled" as const;
    }
  }
  await navigator.clipboard.writeText(data.url);
  return "copied" as const;
}

export function haptic(pattern: number | number[] = 12) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  navigator.vibrate?.(pattern);
}

export function postToServiceWorker(message: { type: string }) {
  navigator.serviceWorker?.controller?.postMessage(message);
}

/** Like postToServiceWorker, but waits until the worker has handled it, or a few seconds: an older one may not know it. */
export async function askServiceWorker(message: { type: string }, timeout = 3000) {
  const worker = (await navigator.serviceWorker?.getRegistration())?.active;
  if (!worker) return;
  await new Promise<void>((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => resolve();
    setTimeout(resolve, timeout);
    worker.postMessage(message, [channel.port2]);
  });
}
