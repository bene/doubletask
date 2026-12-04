import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import { VitePWA } from "vite-plugin-pwa";

const dir = (p: string) => fileURLToPath(new URL(p, import.meta.url));

const THEME_COLOR = "#6d4aff";

const manifest = {
  id: "/",
  name: "DoubleTask — body doubling for your to-dos",
  short_name: "DoubleTask",
  description:
    "Plan tomorrow with your buddy, work side by side, and keep your streak alive. Body doubling, digitalized.",
  lang: "en",
  dir: "ltr" as const,
  start_url: "/?source=pwa",
  scope: "/",
  display: "standalone" as const,
  display_override: ["window-controls-overlay" as const, "standalone" as const, "minimal-ui" as const],
  orientation: "any" as const,
  theme_color: THEME_COLOR,
  background_color: "#0f0d17",
  categories: ["productivity", "lifestyle", "social"],
  icons: [
    { src: "/pwa-64x64.png", sizes: "64x64", type: "image/png" },
    { src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" },
    { src: "/pwa-512x512.png", sizes: "512x512", type: "image/png" },
    { src: "/maskable-icon-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    { src: "/favicon.svg", sizes: "any", type: "image/svg+xml" },
  ],
  shortcuts: [
    {
      name: "Today's tasks",
      short_name: "Today",
      url: "/?source=shortcut",
      icons: [{ src: "/shortcuts/today.png", sizes: "96x96", type: "image/png" }],
    },
    {
      name: "Plan tomorrow",
      short_name: "Plan",
      url: "/plan?source=shortcut",
      icons: [{ src: "/shortcuts/plan.png", sizes: "96x96", type: "image/png" }],
    },
    {
      name: "Focus room",
      short_name: "Focus",
      url: "/focus?source=shortcut",
      icons: [{ src: "/shortcuts/focus.png", sizes: "96x96", type: "image/png" }],
    },
    {
      name: "Streaks & progress",
      short_name: "Progress",
      url: "/progress?source=shortcut",
      icons: [{ src: "/shortcuts/progress.png", sizes: "96x96", type: "image/png" }],
    },
  ],
  // Share text/links from any app straight into tomorrow's plan.
  share_target: {
    action: "/share",
    method: "GET" as const,
    params: { title: "title", text: "text", url: "url" },
  },
  // `web+doubletask://join/ABC123` opens the invite flow.
  protocol_handlers: [{ protocol: "web+doubletask", url: "/join?link=%s" }],
  launch_handler: { client_mode: ["focus-existing" as const, "auto" as const] },
  handle_links: "preferred" as const,
  edge_side_panel: { preferred_width: 420 },
  screenshots: [
    {
      src: "/screenshots/today-narrow.png",
      sizes: "780x1688",
      type: "image/png",
      form_factor: "narrow" as const,
      label: "Your day and your buddy's progress side by side",
    },
    {
      src: "/screenshots/today-wide.png",
      sizes: "2560x1600",
      type: "image/png",
      form_factor: "wide" as const,
      label: "Today, with live buddy activity",
    },
  ],
};

// The `cli` package owns the build: it wires the `web` frontend and the
// `worker` API into one Nitro + Vite server. web/ and worker/ stay pure source.
// `--mode native` builds only the client, into the Capacitor project (see packages/native).
export default defineConfig(({ command, mode }) => {
  const native = mode === "native";
  if (native && !loadEnv(mode, dir("../web"), "VITE_").VITE_API_URL) {
    throw new Error("Native builds call the API cross-origin: set VITE_API_URL, e.g. VITE_API_URL=https://doubletask.app");
  }

  return {
    root: dir("../web"),
    // Repo root: hoisted node_modules + the worker sources served in dev.
    server: { fs: { allow: [dir("../..")] } },
    build: native ? { outDir: dir("../native/www"), emptyOutDir: true } : undefined,
    plugins: [
      // Before nitro so its dev middleware (manifest) isn't shadowed by the SPA fallback.
      VitePWA({
        strategies: "injectManifest",
        srcDir: "src",
        filename: "sw.ts",
        registerType: "prompt",
        injectRegister: false,
        // The native apps bundle their assets and can't use a service worker; keep only the virtual modules.
        disable: native,
        manifest,
        // Nitro writes the client build to .output/public — the service worker belongs there too.
        outDir: dir("../../.output/public"),
        includeAssets: ["favicon.svg", "apple-touch-icon-180x180.png", "shortcuts/*.png"],
        injectManifest: {
          globDirectory: dir("../../.output/public"),
          globPatterns: ["**/*.{js,css,html,svg,png,ico,woff2,webmanifest}"],
          // email/ holds the logo and font that emails load (packages/emails), not app assets.
          globIgnores: ["screenshots/**", "email/**"],
        },
        devOptions: {
          enabled: true,
          type: "module",
          navigateFallback: "index.html",
        },
      }),
      !native &&
        nitro({
          serverDir: dir("../worker/src"),
          output: { dir: dir("../../.output") },
          experimental: { tasks: true },
          // PGlite loads its WebAssembly files from its own package, so it ships next to the bundle.
          traceDeps: ["@electric-sql/pglite"],
          // Without DATABASE_URL, PGlite keeps the database in `pgliteDir` (see worker/src/utils/db.ts).
          // NITRO_PGLITE_DIR overrides it at runtime.
          runtimeConfig: { pgliteDir: command === "serve" ? dir("../../.data/pglite-dev") : ".data/pglite" },
          scheduledTasks: { "*/5 * * * *": ["reminders:plan"] },
        }),
      tanstackRouter({
        target: "react",
        autoCodeSplitting: true,
      }),
      react(),
      tailwindcss(),
    ],
  };
});
