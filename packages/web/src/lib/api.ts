import { API_ORIGIN, isNative, sessionToken, setSessionToken } from "./native";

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

/** Cookies on the web; the native apps authenticate with a bearer token instead. */
async function authHeaders(): Promise<Record<string, string>> {
  if (!isNative) return {};
  const token = await sessionToken();
  return { "x-doubletask-client": "native", ...(token && { authorization: `Bearer ${token}` }) };
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_ORIGIN}/api${path}`, {
      method: init.method ?? (init.body === undefined ? "GET" : "POST"),
      headers: {
        ...(await authHeaders()),
        ...(init.body !== undefined && { "content-type": "application/json" }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError("You're offline. Check your connection and try again.", 0);
  }
  if (res.status === 202 && res.headers.get("x-queued")) return { queued: true } as T;
  const issued = res.headers.get("x-session-token");
  if (issued) await setSessionToken(issued);
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.message ?? "Something went wrong. Please try again.", res.status);
  return data as T;
}
