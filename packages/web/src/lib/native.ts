import { App } from "@capacitor/app";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import type { QueryClient } from "@tanstack/react-query";
import type { AnyRouter } from "@tanstack/react-router";

/** Running inside the Capacitor iOS/Android shell rather than a browser. */
export const isNative = Capacitor.isNativePlatform();

/**
 * Where the API lives. Empty (same origin) on the web and during live reload; the
 * bundled native apps are built with `VITE_API_URL` pointing at the deployed server.
 */
export const API_ORIGIN = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

/** Origin for links people share, like invites. Never `capacitor://localhost`. */
export const PUBLIC_ORIGIN = API_ORIGIN || location.origin;

// ---------------------------------------------------------------------------
// Session token (native only — cookies don't cross from the app's origin to the API)
// ---------------------------------------------------------------------------

const TOKEN_KEY = "session-token";
let token: string | null = null;
const tokenLoaded = isNative
  ? Preferences.get({ key: TOKEN_KEY }).then((r) => {
      token = r.value;
      if (token) void syncWidgetSession();
    })
  : Promise.resolve();

export async function sessionToken() {
  await tokenLoaded;
  return token;
}

export async function setSessionToken(next: string | null) {
  token = next;
  if (next) await Preferences.set({ key: TOKEN_KEY, value: next });
  else await Preferences.remove({ key: TOKEN_KEY });
  await syncWidgetSession();
}

// ---------------------------------------------------------------------------
// Home screen widgets (iOS) — see ios/App/App/WidgetBridgePlugin.swift
// ---------------------------------------------------------------------------

interface WidgetBridgePlugin {
  setSession(options: { apiUrl: string; token: string }): Promise<void>;
  clearSession(): Promise<void>;
  reload(): Promise<void>;
}

const WidgetBridge = registerPlugin<WidgetBridgePlugin>("WidgetBridge");
const hasWidgets = Capacitor.getPlatform() === "ios";

/** The widgets fetch on their own, so they need the API location and our token. */
async function syncWidgetSession() {
  if (!hasWidgets) return;
  await (token ? WidgetBridge.setSession({ apiUrl: PUBLIC_ORIGIN, token }) : WidgetBridge.clearSession()).catch(
    () => undefined,
  );
}

let reloadTimer: ReturnType<typeof setTimeout> | undefined;
function reloadWidgets() {
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => void WidgetBridge.reload().catch(() => undefined), 1500);
}

// ---------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------

/** `doubletask://join/ABC123` → `/join/ABC123`, `doubletask://progress` → `/progress`. */
function pathFromAppUrl(url: string) {
  // In a custom-scheme URL the "host" is really the first path segment.
  const { pathname, search } = new URL(/^https?:/i.test(url) ? url : url.replace(/^[^:]+:\/\//, "https://app/"));
  return pathname + search;
}

export function initNative(qc: QueryClient, router: AnyRouter) {
  if (!isNative) return;

  const open = (url: string) => void router.navigate({ href: pathFromAppUrl(url) });
  void App.getLaunchUrl().then((launch) => launch?.url && open(launch.url));
  void App.addListener("appUrlOpen", ({ url }) => open(url));
  // The live stream doesn't survive the app being suspended — catch up on anything we missed.
  void App.addListener("resume", () => void qc.invalidateQueries());

  if (hasWidgets) {
    // Any fresh overview (our own changes, or the buddy's over the live stream) is worth a widget refresh.
    qc.getQueryCache().subscribe((e) => {
      if (e.type === "updated" && e.action.type === "success" && e.query.queryKey[0] === "overview") reloadWidgets();
    });
    void App.addListener("pause", () => void WidgetBridge.reload().catch(() => undefined));
  }
}
