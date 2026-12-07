# App Store listing

Everything App Store Connect asks for, in the order it asks, ready to paste. Limits are App Store Connect's; `deno task app-store:check` counts the characters.

Placeholders in `[brackets]` need your details. See [checklist.md](checklist.md) for what has to happen before submitting.

## App Information

### Name (30)

```
DoubleTask: Body Doubling
```

### Subtitle (30)

```
The to-do list for two
```

### Category

- Primary: **Productivity**
- Secondary: **Lifestyle**

### Content Rights

Does your app contain, show, or access third-party content? **No.**

### Age Rating

Answer **None** or **No** to everything, except:

- **User-Generated Content: Yes.** Your buddy sees the titles of your tasks, which you type yourself. Nothing is public: content is only shared between two people who paired through an invite.
- **Messaging and Chat: No.** Cheers and nudges are fixed emoji and messages, not free text.
- **Unrestricted Web Access: No.**
- **Advertising: No.**

## Pricing and Availability

- Price: **Free** (no in-app purchases)
- Availability: all countries and regions

## App Privacy

### Privacy Policy URL

```
https://doubletask.app/privacy
```

The policy is in [privacy-policy.md](privacy-policy.md).

### Data collection

Do you or your third-party partners collect data from this app? **Yes.**

| Data type | Collected for | Linked to the user | Used for tracking |
| --- | --- | --- | --- |
| Contact Info → **Name** | App Functionality | Yes | No |
| Contact Info → **Email Address** | App Functionality | Yes | No |
| User Content → **Other User Content** (tasks, repeats, cheers) | App Functionality | Yes | No |
| Identifiers → **User ID** | App Functionality | Yes | No |
| Usage Data → **Product Interaction** (when you start and finish tasks, when you last had the app open) | App Functionality | Yes | No |

Everything else (location, health, financial, contacts, browsing, search, purchases, diagnostics, other data): not collected. The app has no analytics, advertising or crash-reporting SDKs, and no data is used for tracking.

## Version 2.0

### Promotional Text (170)

```
Pair up with a friend, plan tomorrow by 10 PM, and work through your day side by side. See each other's progress live, cheer each other on, and keep your streak alive.
```

### Description (4000)

```
DoubleTask is a to-do list for two. Pair up with a friend, see each other's progress live, and get things done side by side, wherever you both are.

It's built on body doubling: working alongside someone else makes it much easier to start, stay on track and finish. Many people with ADHD swear by it, and it works for anyone who gets more done with a little company.

HOW IT WORKS

• Pair up. Invite your buddy with a link, a QR code or a 6-character code. DoubleTask works in pairs: one buddy, no feeds, no strangers.
• Plan tomorrow, tonight. Add tomorrow's tasks by 10 PM. Then the plan locks: what you planned can be finished, but not quietly dropped.
• Work side by side. Start a task and your buddy sees it, with a timer. Their progress shows up on your screen the moment it happens.
• Cheer each other on. Send a 💪 when your buddy starts something and a 👏 when it's done.
• Keep the streak alive. Finish everything you planned to grow your streak. Nail it on the same day for a duo streak.

FEATURES

• Today: your list and your buddy's, and what each of you is working on right now
• Plan: tomorrow's list, with repeating tasks every day, weekday, week, month or on your own schedule
• Focus room: both your timers side by side, for a quiet co-working session from anywhere
• Progress: your streak, your buddy's, your duo streak, and a heatmap of every day you nailed it
• Carry-over: unfinished tasks move on to the next day, so nothing gets lost
• Notifications when your buddy starts or finishes a task, with a cheer right from the notification
• Live Activity: your task's timer on the Lock Screen and in the Dynamic Island
• Home Screen widgets for today's progress and your heatmaps
• Share a link or some text from any app to turn it into a task
• Works offline: your changes sync as soon as you're back online
• Swipe to finish, start or remove a task
• Light and dark mode, on iPhone and iPad

Your buddy doesn't need an iPhone: DoubleTask also works in any web browser, on Android or on a computer.

No ads. No tracking.
```

### Keywords (100)

Comma-separated, no spaces. Words already in the name, subtitle or category don't need repeating.

```
accountability,partner,friend,adhd,focus,habit,streak,planner,coworking,checklist,goals,routine
```

### Support URL

```
https://doubletask.app/support
```

The page is in [support.md](support.md).

### Marketing URL (optional)

```
https://doubletask.app
```

### Version

`2.0`, as in the Xcode project.

### Copyright

```
2026 Benedict Allerberger
```

### What's New in This Version (4000)

Only shown for updates. Use it if version 1.0, the Capacitor app, was on the App Store.

```
DoubleTask is now a fully native iPhone and iPad app: faster, smoother and right at home on iOS.

• Swipe to finish, start or remove a task
• Live Activity: your task's timer on the Lock Screen and in the Dynamic Island
• Home Screen widgets for today's progress and your heatmaps
• Share a link or some text from any app to turn it into a task
• Works offline: your changes sync as soon as you're back online
• Cheer your buddy right from a notification
• A focus room for working side by side
• Light and dark mode, haptics, and a little confetti for perfect days
```

### Screenshots

- iPhone 6.9" Display: `assets/screenshots/iphone-6.9/` (1320 × 2868), in file order. App Store Connect scales them down for the smaller iPhones.
- iPad 13" Display: `assets/screenshots/ipad-13/` (2064 × 2752), in file order.

### App Review Information

#### Sign-in required: Yes

DoubleTask only works with a buddy, so App Review needs an account that is already paired. Before submitting, on the production server:

1. Sign up as `[review account email]` with a password of your choice. Confirm the email if the server sends confirmation mail.
2. On the *Add your buddy* screen, copy the invite link and open it in a private browser window. Sign up a second account, `[buddy account email]`: the two are paired straight away.
3. As the buddy, add a few tasks for today and tomorrow, and start one, so the review account has something to see.
4. Enter the review account below.

```
User name: [review account email]
Password: [review account password]
```

#### Notes

```
DoubleTask is a shared to-do list for two people ("buddies") who see each other's progress live. An account is only useful when it's paired with a buddy, so the demo account above is already paired with a second test account that has tasks of its own.

Things to try:
• Today tab: your tasks and your buddy's. Swipe right on a task to finish or start it, left to remove it. Tap the heart on your buddy's card to send a cheer.
• Plan tab: add tasks for tomorrow. The plan locks at 10 PM in the account's time zone (shown in Settings).
• Focus tab: your timer and your buddy's, side by side.
• Progress tab: streaks and heatmaps.
• Settings → Notifications: turn on push notifications and send a test notification.

Accounts are created in the app with an email address and a password. Shared content (task titles, cheers) is only visible to the one buddy you paired with through an invite; ending the pairing in Settings stops sharing immediately. Account deletion: Settings → Delete Account, at the bottom, confirmed with the account's password.

The app has no in-app purchases, ads, or tracking.
```

#### Contact

Your name, phone number and email, for App Review only.
