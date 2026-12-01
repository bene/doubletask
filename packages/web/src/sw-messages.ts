/** Payload of a Web Push message (built by the server's `sendPush`). */
export interface PushPayload {
  title: string;
  body: string;
  tag?: string;
  url?: string;
  taskId?: string;
  actions?: { action: string; title: string }[];
  renotify?: boolean;
}

/** Messages the service worker sends to open windows. */
export type SwMessage =
  | { type: "push"; payload: PushPayload }
  | { type: "navigate"; url: string }
  | { type: "sync-complete" }
  | { type: "queued" };
