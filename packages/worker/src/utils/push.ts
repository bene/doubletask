import { generateVAPIDKeys, sendNotification, setVapidDetails } from "web-push";
import { sendApns } from "./apns.ts";
import { all, get, run } from "./db.ts";

export interface PushPayload {
  title: string;
  body: string;
  tag?: string;
  url?: string;
  icon?: string;
  actions?: { action: string; title: string }[];
  renotify?: boolean;
  taskId?: string;
}

interface SubscriptionRow {
  endpoint: string;
  p256dh: string;
  auth: string;
}

let vapid: Promise<{ publicKey: string; privateKey: string }> | undefined;

/** VAPID keys from env, or generated once and persisted in the database. */
export function vapidKeys() {
  vapid ??= (async () => {
    const env = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
    let keys = env.publicKey && env.privateKey ? (env as { publicKey: string; privateKey: string }) : undefined;
    if (!keys) {
      const stored = await get<{ value: { publicKey: string; privateKey: string } }>("SELECT value FROM app_kv WHERE key = 'vapid'");
      keys = stored?.value ?? generateVAPIDKeys();
      if (!stored) await run("INSERT INTO app_kv (key, value) VALUES ('vapid', $1)", JSON.stringify(keys));
    }
    setVapidDetails(process.env.VAPID_SUBJECT || "mailto:hello@doubletask.app", keys!.publicKey, keys!.privateKey);
    return keys!;
  })();
  return vapid;
}

/** Notifies every browser and iPhone the user turned notifications on for. */
export async function sendPush(userId: string, payload: PushPayload) {
  await Promise.all([sendWebPush(userId, payload), sendApns(userId, payload)]);
}

async function sendWebPush(userId: string, payload: PushPayload) {
  await vapidKeys();
  // Through a session that's still valid, as for iPhones (see apns.ts).
  const subs = await all<SubscriptionRow>(
    `SELECT p.endpoint, p.p256dh, p.auth FROM push_subscriptions p JOIN sessions s ON s.token_hash = p.session_hash
     WHERE p.user_id = $1 AND s.expires_at > $2`,
    userId, new Date(),
  );
  await Promise.all(
    subs.map(async (s) => {
      try {
        await sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payload),
          { TTL: 60 * 60 * 6, urgency: "high" },
        );
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await run("DELETE FROM push_subscriptions WHERE endpoint = $1", s.endpoint);
        } else {
          console.warn("[push] failed", status ?? err);
        }
      }
    }),
  );
}
