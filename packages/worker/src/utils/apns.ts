import { createPrivateKey, sign, type KeyObject } from "node:crypto";
import { connect, constants, type ClientHttp2Session } from "node:http2";
import { all, run } from "./db.ts";
import type { PushPayload } from "./push.ts";

/**
 * Push notifications for the iOS app, through Apple Push Notification service with token-based
 * authentication (a `.p8` key from the Apple Developer account). Without `APNS_KEY`, `APNS_KEY_ID`
 * and `APNS_TEAM_ID`, iPhones get no pushes.
 */

interface ApnsConfig {
  key: KeyObject;
  keyId: string;
  teamId: string;
  /** The app's bundle id. */
  topic: string;
}

let config: ApnsConfig | null | undefined;

function apnsConfig(): ApnsConfig | null {
  if (config !== undefined) return config;
  const { APNS_KEY, APNS_KEY_ID, APNS_TEAM_ID, APNS_TOPIC } = process.env;
  if (!APNS_KEY || !APNS_KEY_ID || !APNS_TEAM_ID) {
    console.info("[apns] APNS_KEY, APNS_KEY_ID or APNS_TEAM_ID not set: no push notifications to iPhones");
    return (config = null);
  }
  try {
    // The key may come with its line breaks escaped, as many hosts' env settings want it on one line.
    const key = createPrivateKey(APNS_KEY.includes("BEGIN") ? APNS_KEY.replace(/\\n/g, "\n") : Buffer.from(APNS_KEY, "base64"));
    return (config = { key, keyId: APNS_KEY_ID, teamId: APNS_TEAM_ID, topic: APNS_TOPIC || "app.doubletask" });
  } catch (err) {
    console.warn("[apns] APNS_KEY isn't a valid .p8 key:", err instanceof Error ? err.message : err);
    return (config = null);
  }
}

let jwt: { value: string; issuedAt: number } | undefined;

/** The provider token: an ES256 JWT that APNs accepts for an hour. We renew it every 50 minutes. */
function providerToken({ key, keyId, teamId }: ApnsConfig) {
  const now = Math.floor(Date.now() / 1000);
  if (jwt && now - jwt.issuedAt < 50 * 60) return jwt.value;
  const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString("base64url");
  const unsigned = `${encode({ alg: "ES256", kid: keyId })}.${encode({ iss: teamId, iat: now })}`;
  const signature = sign("sha256", Buffer.from(unsigned), { key, dsaEncoding: "ieee-p1363" }).toString("base64url");
  jwt = { value: `${unsigned}.${signature}`, issuedAt: now };
  return jwt.value;
}

const HOSTS = {
  production: "https://api.push.apple.com",
  sandbox: "https://api.sandbox.push.apple.com",
} as const;
type Environment = keyof typeof HOSTS;

const sessions = new Map<Environment, ClientHttp2Session>();

/** One HTTP/2 connection per APNs environment, reopened when it closes. */
function session(environment: Environment) {
  const existing = sessions.get(environment);
  if (existing && !existing.closed && !existing.destroyed) return existing;
  const next = connect(HOSTS[environment]);
  next.on("error", (err) => console.warn(`[apns] ${environment} connection:`, err.message));
  next.on("close", () => sessions.get(environment) === next && sessions.delete(environment));
  // Don't keep the process alive just for an idle connection.
  next.unref();
  sessions.set(environment, next);
  return next;
}

function deliver(environment: Environment, deviceToken: string, headers: Record<string, string>, body: string) {
  return new Promise<{ status: number; reason?: string }>((resolve, reject) => {
    const request = session(environment).request({
      [constants.HTTP2_HEADER_METHOD]: "POST",
      [constants.HTTP2_HEADER_PATH]: `/3/device/${deviceToken}`,
      ...headers,
    });
    let status = 0;
    let data = "";
    request.setEncoding("utf8");
    request.setTimeout(10_000, () => request.close(constants.NGHTTP2_CANCEL));
    request.on("response", (h) => (status = Number(h[constants.HTTP2_HEADER_STATUS])));
    request.on("data", (chunk: string) => (data += chunk));
    request.on("end", () => {
      let reason: string | undefined;
      try {
        reason = data ? (JSON.parse(data) as { reason?: string }).reason : undefined;
      } catch {
        // Not JSON: keep the status alone.
      }
      resolve({ status, reason });
    });
    request.on("error", reject);
    request.end(body);
  });
}

/** Reasons that mean the device token will never work again. */
const GONE = new Set(["BadDeviceToken", "Unregistered", "DeviceTokenNotForTopic"]);

/** Sends to every iPhone signed in to the user's account, through a session that's still valid. */
export async function sendApns(userId: string, payload: PushPayload) {
  const cfg = apnsConfig();
  if (!cfg) return;
  const devices = await all<{ token: string; sandbox: boolean }>(
    `SELECT d.token, d.sandbox FROM apns_devices d JOIN sessions s ON s.token_hash = d.session_hash
     WHERE d.user_id = $1 AND s.expires_at > $2`,
    userId, new Date(),
  );
  if (!devices.length) return;

  // The app reads `url`, `tag` and `taskId` when a notification is tapped or its cheer action used.
  const category = payload.actions?.[0]?.action;
  const body = JSON.stringify({
    aps: {
      alert: { title: payload.title, body: payload.body },
      sound: "default",
      "thread-id": payload.tag?.startsWith("cheer-") ? "cheers" : "buddy",
      ...(category ? { category } : {}),
    },
    url: payload.url ?? "/",
    tag: payload.tag,
    taskId: payload.taskId,
  });
  const headers: Record<string, string> = {
    authorization: `bearer ${providerToken(cfg)}`,
    "apns-topic": cfg.topic,
    "apns-push-type": "alert",
    "apns-priority": "10",
    "apns-expiration": String(Math.floor(Date.now() / 1000) + 6 * 60 * 60),
  };
  // A newer notification with the same tag replaces the older one, as on the web.
  if (payload.tag) headers["apns-collapse-id"] = payload.tag.slice(0, 64);

  await Promise.all(
    devices.map(async (device) => {
      try {
        const { status, reason } = await deliver(device.sandbox ? "sandbox" : "production", device.token, headers, body);
        if (status === 200) return;
        if (status === 410 || (reason && GONE.has(reason))) {
          await run("DELETE FROM apns_devices WHERE token = $1", device.token);
        } else {
          if (reason === "ExpiredProviderToken") jwt = undefined;
          console.warn("[apns] failed", status, reason ?? "");
        }
      } catch (err) {
        console.warn("[apns] failed", err instanceof Error ? err.message : err);
      }
    }),
  );
}
