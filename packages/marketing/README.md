# @doubletask/marketing

What it takes to put DoubleTask on the App Store: the listing texts, the screenshots, and the scripts that make them.

| Path | What |
| --- | --- |
| `app-store/listing.md` | Every App Store Connect field, ready to paste: name, subtitle, description, keywords, App Privacy and age rating answers, review notes |
| `app-store/checklist.md` | What has to happen before submitting, blockers first |
| `app-store/privacy-policy.md`, `app-store/support.md` | The pages behind the privacy policy and support URLs |
| `assets/screenshots/iphone-6.9/` | iPhone screenshots, 1320 × 2868 |
| `assets/screenshots/ipad-13/` | iPad screenshots, 2064 × 2752 |
| `assets/app-icon.png` | The app icon at 1024 × 1024 |
| `screenshots/` | How the screenshots are made |

## Screenshots

```sh
deno task screenshots:capture   # raw screenshots from the Simulator → screenshots/raw/
deno task screenshots:render    # captions and device frames → assets/screenshots/
```

`shots.ts` lists the screenshots in App Store order: the deep link each one opens, light or dark, its backdrop color and its caption (`*word*` is highlighted). To change a caption, edit it there and run `screenshots:render` again: it only needs the raw screenshots, which are checked in.

`screenshots:capture` (iPhone and iPad, or `iphone` / `ipad` alone) needs Xcode with the iOS 27 Simulator. It takes about 10 minutes:

1. builds the server and the iOS app (Debug, pointed at port 3917, so a dev server on port 3000 can keep running);
2. runs the server on a throwaway database with demo data from `seed.ts`: Maya and her buddy Leo, seven months of history, today half done with both of them working on something, tomorrow planned, and Leo's activity. A third account without a buddy is for the pairing screen;
3. switches the iPhone 18 Pro Max and iPad Pro 13-inch (M5) simulators to US English, signs the app in with the Debug-only `DOUBLETASK_TOKEN` launch variable, opens each shot's deep link (`DOUBLETASK_OPEN`), stops the focus timers' digits from rolling (`DOUBLETASK_SCREENSHOTS`) and takes the screenshot. The status bar shows full battery and signal, and the real time, which matches the data.

Afterwards the simulators get their language and region back, and the app is uninstalled from them. The data is tied to the current time, so run it before 10 PM, while tomorrow's plan is still open.

`screenshots:render` lays out each screenshot with `frame.css` in headless Google Chrome (with a throwaway profile) and writes PNGs without an alpha channel, which App Store Connect rejects. It needs Google Chrome and ImageMagick (`brew install imagemagick`).

## Listing

```sh
deno task app-store:check   # characters per field, against App Store Connect's limits
```
