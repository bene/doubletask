import { useEffect, useState, useSyncExternalStore } from "react";
import { isNative, setKeepAwake } from "./native";

/** Re-render every `intervalMs` with the current time. */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

const subscribeOnline = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

export const useOnline = () => useSyncExternalStore(subscribeOnline, () => navigator.onLine);

/** Keep the screen on while `active` (Screen Wake Lock API, or the native idle timer in the apps). */
export function useWakeLock(active: boolean) {
  const [locked, setLocked] = useState(false);
  useEffect(() => {
    if (!active) return;
    if (isNative) {
      setKeepAwake(true);
      return () => setKeepAwake(false);
    }
    if (!("wakeLock" in navigator)) return;
    let sentinel: WakeLockSentinel | undefined;
    let cancelled = false;
    const acquire = async () => {
      try {
        sentinel = await navigator.wakeLock.request("screen");
        if (cancelled) return void sentinel.release();
        setLocked(true);
        sentinel.addEventListener("release", () => setLocked(false));
      } catch {
        setLocked(false);
      }
    };
    void acquire();
    // The lock is dropped whenever the page is hidden; take it back on return.
    const onVisible = () => document.visibilityState === "visible" && void acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      void sentinel?.release();
      setLocked(false);
    };
  }, [active]);
  return {
    supported: isNative || (typeof navigator !== "undefined" && "wakeLock" in navigator),
    locked: isNative ? active : locked,
  };
}
