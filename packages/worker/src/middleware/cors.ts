import { defineHandler, handleCors } from "nitro/h3";

/**
 * The native apps load the client from their own origin and call the API cross-origin
 * with a bearer token. No credentials mode: session cookies never leave the web origin.
 */
const NATIVE_ORIGINS = [
  "capacitor://localhost", // iOS
  "https://localhost", // Android
];

export default defineHandler((event) => {
  if (!event.url.pathname.startsWith("/api/")) return undefined;
  const preflight = handleCors(event, {
    origin: NATIVE_ORIGINS,
    methods: ["GET", "POST", "PATCH", "DELETE"],
    allowHeaders: ["authorization", "content-type", "x-doubletask-client"],
    exposeHeaders: ["x-session-token"],
    maxAge: "86400",
  });
  return preflight || undefined;
});
