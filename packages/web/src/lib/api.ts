export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** Marker returned when the service worker queued a write for background sync. */
export interface Queued {
  queued: true;
}

export const isQueued = (value: unknown): value is Queued =>
  typeof value === "object" && value !== null && (value as Queued).queued === true;

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const method = init.method ?? (init.body === undefined ? "GET" : "POST");
  const headers: Record<string, string> = {};
  if (init.body !== undefined) headers["content-type"] = "application/json";
  // A write the service worker queues offline is replayed later, with this header as it was: the server judges
  // it by the day and the plan deadline as they were when it was made.
  if (method !== "GET") headers["x-doubletask-made-at"] = String(Date.now());
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError("You're offline. Check your connection and try again.", 0);
  }
  if (res.status === 202 && res.headers.get("x-queued")) return { queued: true } as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.message ?? "Something went wrong. Please try again.", res.status);
  return data as T;
}
