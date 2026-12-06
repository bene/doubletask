/**
 * The App Store screenshots: what each one shows and what it says. `capture.ts` takes the raw
 * screenshots in the Simulator, `render.ts` puts them in a device frame under the caption.
 * Their order here is their order in the App Store.
 */

export type Account = "maya" | "solo";
export type Theme = "violet" | "coral" | "flame" | "night";

export interface Shot {
  /** File name, without the number and extension. */
  id: string;
  /** Who's signed in: Maya (paired with Leo, months of history) or a new account that has no buddy yet. */
  account: Account;
  /** Deep link the app opens after launch (see `AppModel.open`). */
  link: string;
  dark?: boolean;
  /** Not taken on iPad. */
  iphoneOnly?: boolean;
  theme: Theme;
  /** `*word*` is highlighted. Line breaks are kept. */
  headline: string;
  subline: string;
}

export const shots: Shot[] = [
  {
    id: "today",
    account: "maya",
    link: "doubletask://today",
    theme: "violet",
    headline: "Get things done.\n*Together.*",
    subline: "Pair up with a friend and work through your day side by side.",
  },
  {
    id: "buddy",
    account: "maya",
    link: "doubletask://buddy",
    theme: "coral",
    headline: "See your buddy's\nday, *live*",
    subline: "What they're working on right now, and what's left.",
  },
  {
    id: "focus",
    account: "maya",
    link: "doubletask://focus",
    dark: true,
    theme: "night",
    headline: "Work side by side,\n*wherever you are*",
    subline: "The focus room runs both your timers, like a quiet co-working session.",
  },
  {
    id: "plan",
    account: "maya",
    link: "doubletask://plan",
    theme: "violet",
    headline: "Plan tomorrow,\n*tonight*",
    subline: "Lock in your list by 10 PM. Repeat the things that matter.",
  },
  {
    id: "progress",
    account: "maya",
    link: "doubletask://progress",
    theme: "flame",
    headline: "Keep the\n*streak* alive",
    subline: "Your streak, your duo streak, and every day you nailed it.",
  },
  {
    id: "activity",
    account: "maya",
    link: "doubletask://activity",
    theme: "coral",
    headline: "Cheer each\nother *on*",
    subline: "Send a 💪 when your buddy starts a task, and a 👏 when it's done.",
  },
  {
    id: "pair",
    account: "solo",
    link: "doubletask://today",
    iphoneOnly: true,
    theme: "violet",
    headline: "Pair up\nin *seconds*",
    subline: "Share a link, show a QR code, or type a 6-character code.",
  },
];

/** The Simulator devices, and the screenshot sizes App Store Connect asks for. */
export const devices = {
  iphone: { simulator: "iPhone 18 Pro Max", folder: "iphone-6.9", width: 1320, height: 2868 },
  ipad: { simulator: "iPad Pro 13-inch (M5)", folder: "ipad-13", width: 2064, height: 2752 },
} as const;
export type Device = keyof typeof devices;
