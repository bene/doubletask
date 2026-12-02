import { App } from "@capacitor/app";
import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle } from "@capacitor/core";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { Preferences } from "@capacitor/preferences";
import { Share } from "@capacitor/share";
import type { QueryClient } from "@tanstack/react-query";
import type { AnyRouter } from "@tanstack/react-router";

/** Running inside the Capacitor iOS/Android shell rather than a browser. */
export const isNative = Capacitor.isNativePlatform();
const platform = Capacitor.getPlatform();

if (isNative) {
  // WKWebView zooms in on double-tap and when a field under 16px gets focus, and Capacitor then turns
  // pinch off for good, so the page stays zoomed in. Native apps don't zoom.
  document
    .querySelector('meta[name="viewport"]')
    ?.setAttribute("content", "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover");
  // Hooks for the native-only rules in styles.css.
  document.documentElement.classList.add("native", platform);
}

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
// Native UI — see ios/App/App/NativeUIPlugin.swift and android/…/NativeUIPlugin.java
// ---------------------------------------------------------------------------

interface NativeUIPlugin {
  setKeepAwake(options: { enabled: boolean }): Promise<void>;
  /** iOS only: Android styles its bars through SystemBars. */
  setAppearance(options: { theme: string }): Promise<void>;
  /** iOS only: Android hides its bars through SystemBars. */
  setImmersive(options: { enabled: boolean }): Promise<void>;
}

const NativeUI = registerPlugin<NativeUIPlugin>("NativeUI");
const ignore = () => undefined;

/** The status bar (and on iOS the keyboard and system UI) follow the in-app theme, not the device's. */
export function setNativeTheme(theme: string, resolved: string | undefined) {
  if (platform === "ios") void NativeUI.setAppearance({ theme }).catch(ignore);
  else if (platform === "android") {
    void SystemBars.setStyle({ style: resolved === "dark" ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(ignore);
  }
}

/** Full screen for the focus room: hides the status bar, plus the navigation bar on Android. */
export function setImmersive(enabled: boolean) {
  if (platform === "ios") void NativeUI.setImmersive({ enabled }).catch(ignore);
  else if (platform === "android") void (enabled ? SystemBars.hide() : SystemBars.show()).catch(ignore);
}

/** Stands in for the Screen Wake Lock API, which neither web view supports reliably. */
export function setKeepAwake(enabled: boolean) {
  void NativeUI.setKeepAwake({ enabled }).catch(ignore);
}

/** `navigator.vibrate` does nothing on iOS, so feedback goes through the Taptic Engine / vibrator. */
export function nativeHaptic(kind: "tap" | "success") {
  void (
    kind === "tap" ? Haptics.impact({ style: ImpactStyle.Light }) : Haptics.notification({ type: NotificationType.Success })
  ).catch(ignore);
}

/** The system share sheet. Android's WebView has no Web Share API. */
export async function nativeShare(data: { title: string; text: string; url: string }) {
  try {
    await Share.share({ ...data, dialogTitle: data.title });
    return "shared" as const;
  } catch (err) {
    return /cancel/i.test(err instanceof Error ? err.message : String(err)) ? ("cancelled" as const) : ("failed" as const);
  }
}

// ---------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------

const TABS = ["/plan", "/focus", "/progress", "/settings"];

/** Android back: close what's open, then step back from a tab to Today, then leave the app. */
function handleBack(router: AnyRouter, canGoBack: boolean) {
  // Toasts are alertdialogs too, but back shouldn't be spent on them.
  const overlay = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"], [role="menu"]')]
    .filter((el) => !el.closest(".toast-region"))
    .at(-1);
  if (overlay) return void overlay.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));

  const path = router.state.location.pathname;
  if (TABS.includes(path)) void router.navigate({ to: "/" });
  else if (path !== "/" && canGoBack) router.history.back();
  else void App.minimizeApp();
}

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
  // Without a listener, back at the root does nothing instead of leaving the app.
  if (platform === "android") void App.addListener("backButton", ({ canGoBack }) => handleBack(router, canGoBack));

  if (hasWidgets) {
    // Any fresh overview (our own changes, or the buddy's over the live stream) is worth a widget refresh.
    qc.getQueryCache().subscribe((e) => {
      if (e.type === "updated" && e.action.type === "success" && e.query.queryKey[0] === "overview") reloadWidgets();
    });
    void App.addListener("pause", () => void WidgetBridge.reload().catch(() => undefined));
  }
}
