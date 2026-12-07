# DoubleTask — body doubling for your to-do list

Plan tomorrow with a buddy, work side by side, and keep your streaks alive.

- **Pairs only.** Signing up requires adding a buddy, via invite link, QR code or 6-character code. Opening an invite link pairs you automatically.
- **Plan by 10 PM.** Tasks for a day must be planned by 10 PM the evening before, in each person's own time zone. After that the plan is locked: planned tasks can't be removed, but they can be finished. You can still add *extras*, which don't count toward the streak. If you join after a deadline, you can still plan that day.
- **Repeating tasks.** The ↻ button next to the task field offers Reminders-style presets (every day, weekday, weekend, week, other week, month or year) and a custom rule: every *n* days, weeks, months or years, on chosen weekdays, on days of the month or "the last Friday", with an optional end date. Each occurrence lands on its day's plan by itself and counts toward the streak when the repeat was set before that day's plan locked. Removing one skips it once. Change or stop a repeat from a task's menu or from the *Repeating* list on the Plan page.
- **Carry-over.** At midnight, unfinished tasks move on to the new day, ahead of its plan, marked *From Mon*. The original stays unfinished on its own day, so history and streaks stay honest. Carried-over tasks count toward the new day's streak, but they can be removed (or renamed) any time, even after the lock. Nothing is duplicated: a task already on the new day's list, by title or as the next occurrence of the same repeat, isn't copied again.
- **Offline counts.** Changes made without a connection count as made when they were, once they sync within a week. A task finished at 11 PM counts for that day even if it only syncs the next morning, and it doesn't move on to the new day. One planned before 10 PM stays planned. Something done after midnight on a list that hadn't caught up with the new day yet goes to where the task moved on to.
- **Live progress.** You see your buddy's tasks, what they're working on right now (with a timer) and whether they're online. When one of you starts or finishes a task, the other gets a push notification and an in-app toast, with a one-tap emoji cheer.
- **Streaks.** A day counts when at least one task was planned and every planned task got done. There are personal streaks, a duo streak (days you *both* nailed it), and a calendar heatmap for each person.
- **Focus room.** A side-by-side stopwatch view of you and your buddy, with Screen Wake Lock and full screen.
- **Account emails.** After signing up you get a link to confirm your email, and the app shows a reminder until you do. *Forgot password?* on the sign-in page emails a reset link; resetting signs you out everywhere else and sends a "your password was changed" notice.
- **Deleting your account.** *Settings → Delete account* (or, without a buddy yet, on the pairing screen) asks for your password, then deletes the account and everything in it: tasks, repeats, activity, sessions and push subscriptions. The buddy is unpaired and told, as with *Unpair*. A confirmed address gets one last email.

## Stack

| Package | What |
| --- | --- |
| `packages/web` | React 19, HeroUI v3, Tailwind v4, TanStack Router + Query, custom Workbox service worker (`src/sw.ts`) |
| `packages/worker` | Nitro v3 API (`src/api`), Postgres (embedded PGlite, or a server via `DATABASE_URL`), SSE, Web Push, scheduled tasks |
| `packages/shared` | Types, time-zone-aware date helpers, streak logic, and notification copy shared by client and server |
| `packages/emails` | Transactional emails built with [React Email](https://react.email), rendered by the worker and sent with Nodemailer |
| `packages/cli` | Owns the build: wires `web` + `worker` into one Vite + Nitro app, plus `vite-plugin-pwa` |
| `packages/ios` | Native iOS app in SwiftUI, with home screen widgets and a Live Activity |
| `packages/marketing` | App Store listing texts, privacy policy, and the screenshots with the scripts that make them |

## PWA features

- Installable: a manifest with any and maskable icons, screenshots, `display_override` (Window Controls Overlay), `launch_handler`, `edge_side_panel`, and a custom install prompt (with Add to Home Screen instructions on iOS).
- **Offline**: the app shell and assets are precached, and the HTML shell is served network-first with a cache fallback. API reads are cached network-first.
- **Offline writes**: task changes made offline are queued (Background Sync, plus a replay whenever the app comes back online, for up to a week) and shown optimistically until they sync, even across reloads. Each carries the time it was made, so the server counts it as it would have then (see *Offline counts*). Signing out drops the ones that haven't synced, after asking, since the queued requests would go out as whoever signs in next. It needs a connection: only the server can remove the session cookie.
- **Web Push** (VAPID) with notification actions: *Send 💪 / Send 👏* lets you cheer straight from the notification. As on iPhone, a browser only gets pushes while the session that registered it lasts: signing out, also elsewhere or by resetting the password, stops them. The app hands the browser's subscription to each new session on load and after signing in, so they pick up again for whoever signs in next.
- **App badge** showing the number of tasks left today. **Periodic Background Sync** refreshes it in the background.
- **Share target**: share text or a link from any app and it becomes a draft task for tomorrow.
- **Shortcuts** for Today, Plan, Focus and Progress, plus a `web+doubletask:` protocol handler for invite links.
- Persistent storage, Screen Wake Lock, Web Share (with a clipboard fallback), Vibration haptics, and an update-available prompt.

## iOS app

`packages/ios` is a native SwiftUI app for iOS 26 and later. It talks to the same API as the web client and covers the same ground: sign-up with invites, onboarding, Today, Plan (with repeats and reordering), the focus room, Progress, activity and settings, including changes made offline. A share extension adds tasks from other apps.

- **Platform patterns.** Swipe right on a task to finish it (or start it), swipe left to remove it or set a repeat; touch and hold for the full menu. A repeat is set up on one sheet that says the rule in words and shows the next days it lands on as you change it. Pull to refresh, drag to reorder in *Reorder* mode, and Return in the task field adds the task and keeps the keyboard up for the next one. Sheets, confirmation dialogs, Liquid Glass buttons and a tab bar that shrinks while you scroll.
- **Design.** The palette from `packages/web/src/styles.css` (violet for you, coral for your buddy, orange for streaks), in light and dark, with Plus Jakarta Sans for titles and numbers and the system font for everything else (`Shared/Theme.swift`). Haptics, confetti on perfect days and pairings, and in-app banners for buddy activity with a one-tap cheer.
- **Auth.** Requests send `X-DoubleTask-Client: native`. Sign-in and sign-up return the session in an `X-Session-Token` header, which the app keeps in the keychain and sends as `Authorization: Bearer …`, also on the live stream (`GET /api/events`).
- **Push notifications** go through APNs (see `APNS_*` below). The app registers its device token with `POST /api/push/apns/subscribe`. A device only gets pushes while the session that registered it lasts, so signing out, also elsewhere or by resetting the password, stops them. *Send 💪 / Send 👏* on a buddy notification cheers back without opening the app. In the foreground, buddy activity shows as an in-app banner instead.
- **App icon badge**: tasks left today.
- **Live Activity.** While you work on a task, its timer shows on the Lock Screen and in the Dynamic Island, with your buddy's current task.
- **Quick actions** on the app icon for Today, Plan, Focus and Progress.
- **Deep links.** `doubletask://join/ABC123` opens an invite, `doubletask://plan` (or `focus`, `progress`, `settings`, `activity`, `buddy`) opens a page. `doubletask://plan?draft=…` puts a draft task on the Plan page. Invite QR codes contain the web link (`https://<server>/join/ABC123`), which the app's scanner also reads.
- **Offline.** The last overview is cached, so the app opens straight into your day, also without a connection. Task changes (add, finish, start, rename, repeat, remove, reorder) show right away and go to the server through an outbox (`App/Outbox.swift`, `App/AppModel+Sync.swift`), one after another in the order they were made. When the server can't be reached they wait, also across launches, and go out when the connection is back: on the live stream's reconnect, when the network returns, when the app comes to the foreground, or with *Retry*. Until the server has a change, it's laid on top of every overview the app loads, like `pending.ts` on the web. Each change carries the time it was made, so the server counts it as it would have then (see *Offline counts*). A change the server refuses anyway (the day is full, or it waited more than a week) is taken back off the list with a message, and the rest go on. Today, Plan and Focus show a banner while you're offline. Requests are safe to repeat, since new tasks carry their id. Cheers and nudges still need a connection.
- **Share extension.** *DoubleTask* in the share sheet turns shared text or a link (with the page's title) into a task for today or tomorrow, remembering the last choice and saying whether the plan has locked. The `DoubleTaskShare` extension adds it with the app's session from the App Group. Without a connection it leaves the task in the App Group's container (`Shared/SharedInbox.swift`), and the app adds it to its outbox the next time it's opened.

### Widgets

The `DoubleTaskWidget` extension has two widgets and the Live Activity:

- **Today** (small, medium): your and your buddy's progress rings for today, what each of you is working on right now, and personal and duo streaks.
- **Heatmaps** (small, medium, large): both calendar heatmaps, sized to fit the widget, using the same color ramp as the Progress page.

The widgets fetch `GET /api/widget` themselves, every 15 minutes (Today) or 30 minutes (Heatmaps), and right after midnight. The app also asks them to reload whenever the overview changes and when it goes to the background. They share the session with the app through the `group.app.doubletask` App Group: the token in the shared keychain, the server URL and the last response in shared defaults (`Shared/SessionStore.swift`). When the server can't be reached, they show the last response with an offline marker. The keychain and defaults keys are the ones the earlier Capacitor app used, so people updating from it stay signed in.

### Building

Open `packages/ios/DoubleTask.xcodeproj` in Xcode and run the `DoubleTask` scheme. The first time, choose your team under *Signing & Capabilities* for the `DoubleTask`, `DoubleTaskWidget` and `DoubleTaskShare` targets. All three use the App Group `group.app.doubletask`.

The project leaves out the *Push Notifications* capability, so it also builds with a free (personal) development team, which doesn't support it. Such a build gets no push notifications, and Settings says so. With a paid Apple Developer Program team, add the capability to the `DoubleTask` target under *Signing & Capabilities → + Capability* before you ship. Without it the App Store build gets no pushes either.

The server the app talks to is the `DOUBLETASK_API_URL` build setting of the `DoubleTask` target: `http://localhost:3000` (the dev server) for Debug, `https://doubletask.app` for Release. On the welcome screen, *… → Server* points the app at another server.

In Debug builds, launch environment variables help with screenshots and UI checks in the Simulator: `DOUBLETASK_TOKEN` signs in with a session token (`-` signs out), `DOUBLETASK_OPEN` opens a deep link after launch, e.g. `SIMCTL_CHILD_DOUBLETASK_OPEN=doubletask://plan xcrun simctl launch booted app.doubletask`, and `DOUBLETASK_SCREENSHOTS=1` stops the focus timers' digits from rolling. `packages/marketing` uses them for the App Store screenshots.

## Usage

The workspace is managed with [Deno](https://deno.com). Dependencies stay in `package.json`, and the lockfile is `deno.lock`.

```sh
deno install        # install dependencies
deno task dev       # start the dev server (PGlite database in .data/pglite-dev)
deno task dev:emails  # preview the emails at http://localhost:3030 (runs on Node, which React Email's preview needs)
deno task build     # typecheck, then build to .output/
deno task start     # run the production server (PGlite database in ./.data/pglite)
deno task lint
deno task typecheck
```

### Configuration

| Env var | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string, e.g. `postgres://user:password@host:5432/doubletask`. If unset, the server uses PGlite (see below). |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Web Push keys. If unset, a key pair is generated once and stored in the database. |
| `VAPID_SUBJECT` | Contact for push services, e.g. `mailto:you@example.com` |
| `PORT` | Production server port |
| `SMTP_URL` | SMTP server for emails, e.g. `smtps://user:password@smtp.example.com:465` (`smtp://…:587` upgrades with STARTTLS). For [Resend](https://resend.com/docs/send-with-smtp): `smtps://resend:<API key>@smtp.resend.com:465`. URL-encode special characters in the password. |
| `MAIL_FROM` | Sender, e.g. `DoubleTask <hello@example.com>`. Defaults to `noreply@` the `APP_URL` host. |
| `APP_URL` | The app's public URL, e.g. `https://doubletask.app`, for links in emails. Required for email in production: links are never built from the request's `Host` header. |
| `APNS_KEY`, `APNS_KEY_ID`, `APNS_TEAM_ID` | Push notifications for the iOS app: an APNs authentication key (`.p8`) from *Certificates, Identifiers & Profiles → Keys*, its key ID and your team ID. `APNS_KEY` is the key's contents, with line breaks or with them escaped as `\n`, or base64-encoded. Without these, iPhones get no pushes. |
| `APNS_TOPIC` | The iOS app's bundle ID. Defaults to `app.doubletask`. |

Push notifications and service workers need a secure context, so use `localhost` or HTTPS.

### Emails

The templates live in `packages/emails/emails` and reuse the app's colors, font (Plus Jakarta Sans, where the email client loads web fonts) and logo. They have a dark version for clients that support `prefers-color-scheme`. Their logo and font are served from `packages/web/public/email`, which `packages/emails/emails/static` links to for the preview.

| Email | Sent when |
| --- | --- |
| Confirm your email | Someone signs up, or asks for a new link from the app's reminder. The link works for 24 hours and doesn't need a session, so it can open in any browser. |
| Reset your password | Someone asks on *Forgot password?*. The response is the same whether or not the account exists. The link works once, for an hour. |
| Your password was changed | A password reset goes through. |

The same address gets at most one email of a kind a minute, and five an hour. Emailed tokens are stored hashed, like sessions, and only work for the address they were sent to.

- **In production** emails need `SMTP_URL` and `APP_URL`. Without them, or with an `SMTP_URL` that isn't a valid URL, email is off: nobody is asked to confirm their address, and *Forgot password?* says the server can't send email. The server logs which mode it's in at startup.
- **In dev** without `SMTP_URL`, emails are written to the server log, links included. Set `SMTP_URL` to send them, for example to a local [Mailpit](https://mailpit.axllent.org) (`smtp://localhost:1025`).

### Database

The server talks to Postgres and creates its tables on start.

- **Without `DATABASE_URL`** it uses [PGlite](https://pglite.dev), Postgres compiled to WebAssembly and running inside the server process. No database server is needed. The data lives in a directory: `./.data/pglite`, or `.data/pglite-dev` in dev. `NITRO_PGLITE_DIR` moves it. Only one process may open a PGlite directory at a time.
- **With `DATABASE_URL`** it connects to that Postgres server through a connection pool. TLS options go in the URL, e.g. `?sslmode=require`.

### Deploying with Docker / Dokploy

The `Dockerfile` builds the app and runs the Nitro server on Deno as a non-root user, on port `3000`. `GET /api/health` backs the container health check.

- **Mount a persistent volume at `/app/.data`**, unless you set `DATABASE_URL`. The PGlite database lives there. Without the volume, every redeploy wipes all data.
- Set `VAPID_SUBJECT`. Also set `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` if you don't want the keys tied to the database.
- Set `SMTP_URL`, `MAIL_FROM` and `APP_URL` (your HTTPS domain) to send account emails.
- Set `APNS_KEY`, `APNS_KEY_ID` and `APNS_TEAM_ID` for push notifications to the iOS app.
- Run a **single replica**. The in-process SSE bus and the scheduled reminders assume one instance. With PGlite, also stop the old container before the new one starts (no start-first rolling updates): two processes must never open the same data directory.

In Dokploy: create an Application, set *Build Type* to **Dockerfile**, add a volume mount at `/app/.data`, then add a domain with HTTPS pointing to container port `3000`.

Repeats and carry-over are applied lazily, once per person per local day, by the first request that needs that person's days (their own, their buddy's, the widget's or the reminder task's). `users.synced_on` records the day that last happened.

Task writes may say when they were made, in `X-DoubleTask-Made-At` (epoch milliseconds), and both clients always do. The server judges a write by the day and the plan deadline at that time, if it's at most `LIMITS.offlineDays` old and not in the future (`madeAt` in `utils/tasks.ts`). A write about a day that has ended since then settles carry-over again (`settleCarryOver` in `utils/sync.ts`): a task finished in time loses its untouched copies on later days, and one still open moves on. A write aimed at a task that had moved on before the write was made goes to the task's copy (`taskOn`).

The `reminders:plan` task runs every 5 minutes. It sends a push at 9 PM, local time, to anyone who hasn't planned tomorrow yet. In dev you can trigger it manually at `/_nitro/tasks/reminders:plan`.
