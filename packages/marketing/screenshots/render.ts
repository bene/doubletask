/**
 * Turns the raw screenshots into the App Store ones: the caption from `shots.ts` on a backdrop in
 * the app's colors, the screenshot in a device frame below (`frame.css`). Renders with headless
 * Google Chrome and writes `assets/screenshots/<device>/NN-<shot>.png` at the sizes App Store
 * Connect asks for, without an alpha channel, which it rejects.
 *
 *   deno task screenshots:render
 */
import { type Device, devices, type Shot, shots } from "./shots.ts";

const here = new URL("./", import.meta.url);
const assets = new URL("../assets/screenshots/", import.meta.url).pathname;
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

/** Layout per device, in px of the final image. */
const layouts = {
  iphone: {
    headline: 104, subline: 46, top: 150, side: 90, bottom: 110,
    screenWidth: 900, bezel: 22, corner: 0.136,
    // Measured on the iPhone 18 Pro Max's 1320 px wide screenshot.
    island: { left: 517, top: 41, width: 285, height: 111 },
    buttons: [
      { side: "left", top: 0.17, height: 0.035 },
      { side: "left", top: 0.235, height: 0.065 },
      { side: "left", top: 0.315, height: 0.065 },
      { side: "right", top: 0.26, height: 0.1 },
    ],
  },
  ipad: {
    headline: 128, subline: 54, top: 150, side: 160, bottom: 110,
    screenWidth: 1420, bezel: 34, corner: 0.024,
    island: null,
    buttons: [],
  },
} as const;

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function page(shot: Shot, device: Device) {
  const { width, height } = devices[device];
  const l = layouts[device];
  const scale = l.screenWidth / width;
  const screenHeight = height * scale;
  const vars = {
    "--width": `${width}px`, "--height": `${height}px`, "--headline": `${l.headline}px`, "--subline": `${l.subline}px`,
    "--top": `${l.top}px`, "--side": `${l.side}px`, "--bottom": `${l.bottom}px`, "--screen-width": `${l.screenWidth}px`,
    "--bezel": `${l.bezel}px`, "--corner": `${l.corner * l.screenWidth}px`,
  };
  // Plus Jakarta Sans sets a full stop well apart from the word before it.
  const tighten = (html: string) => html.replace(/(\p{L})([.,])/gu, '$1<span class="tight">$2</span>');
  const headline = tighten(escape(shot.headline).replace(/\*(.+?)\*/g, "<em>$1</em>").replace(/\n/g, "<br>"));
  const island = l.island
    ? `<div class="island" style="left:${l.bezel + l.island.left * scale}px;top:${l.bezel + l.island.top * scale}px;width:${l.island.width * scale}px;height:${l.island.height * scale}px"></div>`
    : "";
  const buttons = l.buttons
    .map((b) => `<div class="button ${b.side}" style="top:${l.bezel + b.top * screenHeight}px;height:${b.height * screenHeight}px"></div>`)
    .join("");
  const screenshot = new URL(`raw/${device}/${shot.id}.png`, here).href;

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<link rel="stylesheet" href="${new URL("frame.css", here).href}">
<style>body { ${Object.entries(vars).map(([k, v]) => `${k}: ${v};`).join(" ")} }</style>
</head>
<body class="${shot.theme}">
<div class="caption"><h1>${headline}</h1><p>${tighten(escape(shot.subline))}</p></div>
<div class="device"><img src="${screenshot}">${island}${buttons}</div>
</body>
</html>`;
}

async function run(cmd: string, args: string[]) {
  const output = await new Deno.Command(cmd, { args, stdout: "piped", stderr: "piped" }).output();
  if (!output.success) throw new Error(`${cmd} failed: ${new TextDecoder().decode(output.stderr).slice(-1500)}`);
}

const tmp = await Deno.makeTempDir({ prefix: "doubletask-render-" });
try {
  for (const device of Object.keys(devices) as Device[]) {
    const { width, height, folder } = devices[device];
    const out = `${assets}${folder}`;
    await Deno.remove(out, { recursive: true }).catch(() => {});
    await Deno.mkdir(out, { recursive: true });

    let number = 0;
    for (const shot of shots) {
      if (device === "ipad" && shot.iphoneOnly) continue;
      try {
        await Deno.stat(new URL(`raw/${device}/${shot.id}.png`, here));
      } catch {
        console.warn(`No raw ${device} screenshot for "${shot.id}": run screenshots:capture first.`);
        continue;
      }
      number++;
      const html = `${tmp}/${device}-${shot.id}.html`;
      const png = `${tmp}/${device}-${shot.id}.png`;
      await Deno.writeTextFile(html, page(shot, device));
      await run(CHROME, [
        "--headless", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
        "--allow-file-access-from-files", `--user-data-dir=${tmp}/chrome`, "--virtual-time-budget=5000",
        `--window-size=${width},${height}`, `--screenshot=${png}`, `file://${html}`,
      ]);
      const file = `${out}/${String(number).padStart(2, "0")}-${shot.id}.png`;
      // Exactly the size App Store Connect wants, and no alpha channel.
      await run("magick", [png, "-crop", `${width}x${height}+0+0`, "+repage", "-background", "white", "-alpha", "remove", "-alpha", "off", "-strip", file]);
      console.log(file);
    }
  }
} finally {
  await Deno.remove(tmp, { recursive: true });
}
