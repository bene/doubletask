import { describeActivity, type Activity, type Overview, type ServerEvent } from "@doubletask/shared";
import { toast } from "@heroui/react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { createElement, useEffect } from "react";
import type { SwMessage } from "../sw-messages";
import { activityQuery, meQuery, overviewQuery } from "./queries";
import { api } from "./api";
import { API_ORIGIN, sessionToken } from "./native";
import { clearPending, hasPending } from "./pending";
import { haptic, postToServiceWorker } from "./pwa";

function showActivityToast(activity: Activity) {
  const copy = describeActivity(activity);
  const cheerable = activity.type === "task_started" || activity.type === "task_finished" || activity.type === "all_done";
  const emoji = activity.type === "task_started" ? "💪" : "👏";
  const id = toast(copy.title, {
    description: copy.body,
    indicator: createElement("span", { className: "text-lg leading-none", "aria-hidden": true }, copy.icon),
    timeout: 6000,
    actionProps: cheerable
      ? {
          children: `Send ${emoji}`,
          variant: "tertiary",
          size: "sm",
          onPress: () => {
            void api("/cheer", { body: { emoji } }).then(() => toast.close(id));
          },
        }
      : undefined,
  });
}

/**
 * Live connection to the server (SSE) plus messages from the service worker.
 * Keeps React Query caches fresh and surfaces buddy activity as toasts.
 */
export function useLiveUpdates(enabled: boolean) {
  const qc = useQueryClient();
  const router = useRouter();

  useEffect(() => {
    if (!enabled) return;
    let source: EventSource | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    let closed = false;

    const connect = async () => {
      // EventSource can't send headers, so the native apps pass their token in the URL.
      const token = await sessionToken();
      if (closed) return;
      source = new EventSource(`${API_ORIGIN}/api/events${token ? `?token=${encodeURIComponent(token)}` : ""}`);
      source.onmessage = (msg) => {
        const event = JSON.parse(msg.data) as ServerEvent;
        switch (event.type) {
          case "hello":
            attempts = 0;
            // (Re)connected — anything could have changed while we were away.
            void qc.invalidateQueries();
            break;
          case "tasks":
            void qc.invalidateQueries({ queryKey: overviewQuery.queryKey });
            void qc.invalidateQueries({ queryKey: ["history"] });
            void qc.invalidateQueries({ queryKey: ["day"] });
            void qc.invalidateQueries({ queryKey: ["series"] });
            break;
          case "activity":
            qc.setQueryData<Activity[]>(activityQuery.queryKey, (list) => [event.activity, ...(list ?? [])]);
            showActivityToast(event.activity);
            haptic([20, 40, 20]);
            if (event.activity.type === "paired" || event.activity.type === "unpaired") {
              void qc.invalidateQueries({ queryKey: meQuery.queryKey });
            }
            break;
          case "buddy":
            void qc.invalidateQueries({ queryKey: meQuery.queryKey });
            void qc.invalidateQueries({ queryKey: overviewQuery.queryKey });
            break;
          case "presence":
            qc.setQueryData<Overview>(overviewQuery.queryKey, (o) =>
              o?.buddy && o.buddy.user.id === event.userId ? { ...o, buddy: { ...o.buddy, online: event.online, lastSeenAt: event.lastSeenAt } } : o,
            );
            break;
        }
      };
      source.onerror = () => {
        // Browsers retry on their own for network blips; back off if the server closed on us.
        if (source?.readyState === EventSource.CLOSED) {
          source.close();
          retry = setTimeout(() => void connect(), Math.min(30_000, 1000 * 2 ** attempts++));
        }
      };
    };

    void connect();
    return () => {
      closed = true;
      clearTimeout(retry);
      source?.close();
    };
  }, [enabled, qc]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (e: MessageEvent<SwMessage>) => {
      const msg = e.data;
      // Buddy activity already arrives over SSE; only surface the other pushes (reminders, tests).
      if (msg?.type === "push" && !/^(buddy|cheer)-/.test(msg.payload.tag ?? "")) {
        toast(msg.payload.title, { description: msg.payload.body, timeout: 8000 });
      }
      if (msg?.type === "navigate") void router.navigate({ href: msg.url });
      if (msg?.type === "sync-complete") {
        if (hasPending()) toast.success("Back online — your changes are synced.");
        clearPending();
        void qc.invalidateQueries();
      }
    };
    // Not every browser fires Background Sync; ask the worker to replay whenever we're back.
    const replay = () => postToServiceWorker({ type: "REPLAY_QUEUE" });
    navigator.serviceWorker.addEventListener("message", onMessage);
    window.addEventListener("online", replay);
    if (navigator.onLine && hasPending()) void navigator.serviceWorker.ready.then(replay);
    return () => {
      navigator.serviceWorker.removeEventListener("message", onMessage);
      window.removeEventListener("online", replay);
    };
  }, [qc, router]);
}
