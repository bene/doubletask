/**
 * Takes the raw App Store screenshots in the Simulator, into `screenshots/raw/<device>/`.
 *
 * Builds the server and the iOS app (Debug, pointed at a server on port 3917), runs the server on a
 * throwaway database with the demo data from `seed.ts`, and opens each shot's deep link in the
 * app with the Debug-only `DOUBLETASK_TOKEN` and `DOUBLETASK_OPEN` launch variables. A dev server
 * on port 3000 can keep running.
 *
 *   deno task screenshots:capture [iphone|ipad]
 *
 * Needs Xcode with the iOS 27 Simulator. Run it before 10 PM, while tomorrow's plan is still open.
 */
import { seed } from "./seed.ts";
import { type Device, devices, shots } from "./shots.ts";

const repo = new URL("../../../", import.meta.url).pathname;
const rawDir = new URL("./raw/", import.meta.url).pathname;
const PORT = 3917;
const SERVER = `http://localhost:${PORT}`;
const BUNDLE_ID = "app.doubletask";

const only = Deno.args[0] as Device | undefined;
if (only && !(only in devices)) throw new Error(`Unknown device "${only}": use iphone or ipad.`);

async function run(cmd: string, args: string[], options: { cwd?: string; quiet?: boolean; env?: Record<string, string> } = {}) {
  const output = await new Deno.Command(cmd, { args, cwd: options.cwd, env: options.env, stdout: "piped", stderr: "piped" }).output();
  const text = new TextDecoder().decode(output.stdout);
  if (!output.success) {
    throw new Error(`${cmd} ${args.join(" ")} failed:\n${text.slice(-2000)}\n${new TextDecoder().decode(output.stderr).slice(-2000)}`);
  }
  return text;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function healthy() {
  try {
    return (await fetch(`${SERVER}/api/health`)).ok;
  } catch {
    return false;
  }
}

function startServer(dataDir: string) {
  return new Deno.Command("deno", {
    args: ["run", "-A", ".output/server/index.mjs"],
    cwd: repo,
    env: { PORT: String(PORT), HOST: "127.0.0.1", NITRO_PGLITE_DIR: dataDir },
    stdout: "null",
    stderr: "null",
  }).spawn();
}

async function waitUntilHealthy() {
  for (let i = 0; i < 60; i++) {
    if (await healthy()) return;
    await sleep(500);
  }
  throw new Error("The server didn't start.");
}

/** Open connections keep the server from shutting down gracefully, so it gets 3 seconds. */
async function stopServer(server: Deno.ChildProcess) {
  server.kill("SIGTERM");
  const timeout = setTimeout(() => server.kill("SIGKILL"), 3000);
  await server.status;
  clearTimeout(timeout);
}

/** The newest iOS runtime's simulator with this name. */
async function simulator(name: string) {
  const list = JSON.parse(await run("xcrun", ["simctl", "list", "devices", "available", "-j"])) as {
    devices: Record<string, { name: string; udid: string; state: string }[]>;
  };
  const version = (runtime: string) => (runtime.match(/iOS-(\d+)-(\d+)/) ?? []).slice(1).map(Number);
  const runtimes = Object.keys(list.devices)
    .filter((r) => r.includes("SimRuntime.iOS-"))
    .sort((a, b) => {
      const [a1 = 0, a2 = 0] = version(a);
      const [b1 = 0, b2 = 0] = version(b);
      return b1 - a1 || b2 - a2;
    });
  for (const runtime of runtimes) {
    const device = list.devices[runtime]!.find((d) => d.name === name);
    if (device) return device;
  }
  throw new Error(`No "${name}" simulator. Add one in Xcode → Window → Devices and Simulators.`);
}

if (await healthy()) throw new Error(`Something is already running on ${SERVER}.`);

const tmp = await Deno.makeTempDir({ prefix: "doubletask-screenshots-" });
console.log("Building the server…");
await run("deno", ["task", "--filter", "@doubletask/cli", "build"], { cwd: repo });
console.log("Building the app…");
await run("xcodebuild", [
  "-project", "packages/ios/DoubleTask.xcodeproj", "-scheme", "DoubleTask", "-configuration", "Debug",
  "-destination", "generic/platform=iOS Simulator", "-derivedDataPath", `${tmp}/DerivedData`,
  `DOUBLETASK_API_URL=${SERVER}`, "build",
], { cwd: repo });
const app = `${tmp}/DerivedData/Build/Products/Debug-iphonesimulator/DoubleTask.app`;

// The server creates the schema on its first start; the seed needs it stopped.
const dataDir = `${tmp}/pglite`;
let server = startServer(dataDir);
await waitUntilHealthy();
await stopServer(server);
const { tokens } = await seed(dataDir);
server = startServer(dataDir);
await waitUntilHealthy();

// Leo has the app open, so he shows as online.
const leoOnline = new AbortController();
fetch(`${SERVER}/api/events`, {
  headers: { authorization: `Bearer ${tokens.leo}`, "x-doubletask-client": "native" },
  signal: leoOnline.signal,
}).then((res) => res.body?.pipeTo(new WritableStream())).catch(() => {});

/** Global settings of a booted simulator: language and region. */
async function localeOf(udid: string) {
  const read = (key: string) => run("xcrun", ["simctl", "spawn", udid, "defaults", "read", "-g", key]).catch(() => undefined);
  const locale = (await read("AppleLocale"))?.trim();
  // An array prints as ( "en-US", de ).
  const languages = (await read("AppleLanguages"))?.match(/[^\s(),"]+/g) ?? undefined;
  return { locale, languages };
}

async function setLocale(udid: string, { locale, languages }: { locale?: string; languages?: string[] }) {
  const defaults = (...args: string[]) => run("xcrun", ["simctl", "spawn", udid, "defaults", ...args]).catch(() => {});
  if (locale) await defaults("write", "-g", "AppleLocale", locale);
  else await defaults("delete", "-g", "AppleLocale");
  if (languages) await defaults("write", "-g", "AppleLanguages", "-array", ...languages);
  else await defaults("delete", "-g", "AppleLanguages");
}

async function reboot(udid: string) {
  await run("xcrun", ["simctl", "shutdown", udid]);
  await run("xcrun", ["simctl", "boot", udid]);
  await run("xcrun", ["simctl", "bootstatus", udid, "-b"]);
}

// Capture order: the account without a buddy first, before Maya's Live Activity is running.
const order = [...shots].sort((a, b) => Number(a.account !== "solo") - Number(b.account !== "solo"));
const US = { locale: "en_US", languages: ["en-US"] };

try {
  for (const device of Object.keys(devices) as Device[]) {
    if (only && device !== only) continue;
    const { simulator: name } = devices[device];
    const sim = await simulator(name);
    console.log(`${name} (${sim.udid})`);
    const wasBooted = sim.state === "Booted";
    if (!wasBooted) await run("xcrun", ["simctl", "boot", sim.udid]);
    await run("xcrun", ["simctl", "bootstatus", sim.udid, "-b"]);
    const appearance = (await run("xcrun", ["simctl", "ui", sim.udid, "appearance"])).trim();

    // US English, for the App Store's en-US page. The simulator gets its own settings back afterwards.
    const locale = await localeOf(sim.udid);
    const changeLocale = locale.locale !== US.locale || locale.languages?.[0] !== US.languages[0];
    if (changeLocale) {
      await setLocale(sim.udid, US);
      await reboot(sim.udid);
    }

    try {
      // A fresh install: no Live Activity or cached data from earlier runs.
      await run("xcrun", ["simctl", "uninstall", sim.udid, BUNDLE_ID]);
      await run("xcrun", ["simctl", "install", sim.udid, app]);
      // Full signal and battery. The clock stays real, so it agrees with "Good evening" and the plan's
      // countdown (an overridden time gives the iPad's status bar the wrong weekday).
      await run("xcrun", [
        "simctl", "status_bar", sim.udid, "override", "--dataNetwork", "wifi", "--wifiMode", "active", "--wifiBars", "3",
        "--cellularMode", "active", "--cellularBars", "4", "--batteryState", "charged", "--batteryLevel", "100",
      ]);
      await Deno.mkdir(`${rawDir}${device}`, { recursive: true });

      for (const shot of order) {
        if (device === "ipad" && shot.iphoneOnly) continue;
        await run("xcrun", ["simctl", "ui", sim.udid, "appearance", shot.dark ? "dark" : "light"]);
        await run("xcrun", ["simctl", "launch", "--terminate-running-process", sim.udid, BUNDLE_ID], {
          env: {
            SIMCTL_CHILD_DOUBLETASK_TOKEN: tokens[shot.account],
            SIMCTL_CHILD_DOUBLETASK_OPEN: shot.link,
            // Timers without rolling digits, which a screenshot can catch halfway.
            SIMCTL_CHILD_DOUBLETASK_SCREENSHOTS: "1",
          },
        });
        // Loading, the deep link's transition, and the fonts.
        await sleep(7000);
        await run("xcrun", ["simctl", "io", sim.udid, "screenshot", "--type=png", `${rawDir}${device}/${shot.id}.png`]);
        console.log(`  ${shot.id}`);
      }
    } finally {
      await run("xcrun", ["simctl", "terminate", sim.udid, BUNDLE_ID]).catch(() => {});
      await run("xcrun", ["simctl", "uninstall", sim.udid, BUNDLE_ID]).catch(() => {});
      await run("xcrun", ["simctl", "status_bar", sim.udid, "clear"]);
      if (appearance === "light" || appearance === "dark") await run("xcrun", ["simctl", "ui", sim.udid, "appearance", appearance]);
      if (changeLocale) await setLocale(sim.udid, locale);
      if (!wasBooted) await run("xcrun", ["simctl", "shutdown", sim.udid]);
      else if (changeLocale) await reboot(sim.udid);
    }
  }
} finally {
  leoOnline.abort();
  await stopServer(server);
  await Deno.remove(tmp, { recursive: true });
}
console.log(`Saved to ${rawDir}. Next: deno task screenshots:render`);
