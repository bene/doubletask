# DoubleTask — body doubling for your to-do list

Plan tomorrow with a buddy, work side by side, and keep your streaks alive.

- **Pairs only.** Signing up requires adding a buddy, via invite link, QR code or 6-character code. Opening an invite link pairs you automatically.
- **Plan by 10 PM.** Tasks for a day must be planned by 10 PM the evening before, in each person's own time zone. After that the plan is locked: planned tasks can't be removed, but they can be finished. You can still add *extras*, which don't count toward the streak. If you join after a deadline, you can still plan that day.
- **Live progress.** You see your buddy's tasks, what they're working on right now (with a timer) and whether they're online. When one of you starts or finishes a task, the other gets a push notification and an in-app toast, with a one-tap emoji cheer.
- **Streaks.** A day counts when at least one task was planned and every planned task got done. There are personal streaks, a duo streak (days you *both* nailed it), and a calendar heatmap for each person.
- **Focus room.** A side-by-side stopwatch view of you and your buddy, with Screen Wake Lock and full screen.

## Stack

| Package | What |
| --- | --- |
| `packages/web` | React 19, HeroUI v3, Tailwind v4, TanStack Router + Query, custom Workbox service worker (`src/sw.ts`) |
| `packages/worker` | Nitro v3 API (`src/api`), SQLite via `nitro/database` (`node:sqlite`), SSE, Web Push, scheduled tasks |
| `packages/shared` | Types, time-zone-aware date helpers, streak logic, and notification copy shared by client and server |
| `packages/cli` | Owns the build: wires `web` + `worker` into one Vite + Nitro app, plus `vite-plugin-pwa` |

## PWA features

- Installable: a manifest with any and maskable icons, screenshots, `display_override` (Window Controls Overlay), `launch_handler`, `edge_side_panel`, and a custom install prompt (with Add to Home Screen instructions on iOS).
- **Offline**: the app shell and assets are precached, and the HTML shell is served network-first with a cache fallback. API reads are cached network-first.
- **Offline writes**: task changes made offline are queued (Background Sync, plus a replay whenever the app comes back online) and shown optimistically until they sync, even across reloads.
- **Web Push** (VAPID) with notification actions: *Send 💪 / Send 👏* lets you cheer straight from the notification.
- **App badge** showing the number of tasks left today. **Periodic Background Sync** refreshes it in the background.
- **Share target**: share text or a link from any app and it becomes a draft task for tomorrow.
- **Shortcuts** for Today, Plan, Focus and Progress, plus a `web+doubletask:` protocol handler for invite links.
- Persistent storage, Screen Wake Lock, Web Share (with a clipboard fallback), Vibration haptics, and an update-available prompt.

## Usage

The workspace is managed with [Deno](https://deno.com). Dependencies stay in `package.json`, and the lockfile is `deno.lock`.

```sh
deno install        # install dependencies
deno task dev       # start the dev server (SQLite at .data/doubletask-dev.sqlite)
deno task build     # typecheck, then build to .output/
deno task start     # run the production server (SQLite at ./.data/doubletask.sqlite)
deno task lint
deno task typecheck
```

### Configuration

| Env var | Purpose |
| --- | --- |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Web Push keys. If unset, a key pair is generated once and stored in the database. |
| `VAPID_SUBJECT` | Contact for push services, e.g. `mailto:you@example.com` |
| `PORT` | Production server port |

Push notifications and service workers need a secure context, so use `localhost` or HTTPS.

### Deploying with Docker / Dokploy

The `Dockerfile` builds the app and runs the Nitro server on Deno as a non-root user, on port `3000`. `GET /api/health` backs the container health check.

- **Mount a persistent volume at `/app/.data`.** The SQLite database lives there. Without the volume, every redeploy wipes all data.
- Set `VAPID_SUBJECT`. Also set `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` if you don't want the keys tied to the database.
- Run a **single replica**. SQLite, the in-process SSE bus and the scheduled reminders all assume one instance.

In Dokploy: create an Application, set *Build Type* to **Dockerfile**, add a volume mount at `/app/.data`, then add a domain with HTTPS pointing to container port `3000`.

The `reminders:plan` task runs every 5 minutes. It sends a push at 9 PM, local time, to anyone who hasn't planned tomorrow yet. In dev you can trigger it manually at `/_nitro/tasks/reminders:plan`.
