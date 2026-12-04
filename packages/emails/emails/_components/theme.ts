/**
 * The app's design tokens (packages/web/src/styles.css on top of HeroUI's default theme),
 * converted from oklch() to hex because email clients don't understand oklch().
 */
export const light = {
  background: "#f8f9fd",
  surface: "#ffffff",
  /** --surface-secondary: inset tiles inside a card. */
  tile: "#efeff0",
  foreground: "#18181b",
  muted: "#71717a",
  /** Stands in for the card shadow, which most email clients drop. */
  border: "#e9e9ee",
  separator: "#e4e4e7",
  accent: "#6e53ed",
  accentForeground: "#ffffff",
  /** --accent-soft (the accent at 15%) over the card. */
  accentSoft: "#e9e5fc",
} as const;

/** Applied where the email client supports `prefers-color-scheme` (Apple Mail, Outlook on Apple devices, …). */
export const dark = {
  background: "#0d0c13",
  surface: "#16161e",
  tile: "#232325",
  foreground: "#fcfcfc",
  muted: "#9f9fa9",
  border: "#28282c",
  separator: "#28282c",
  accent: "#968bff",
  accentForeground: "#0c0c16",
  accentSoft: "#252439",
} as const;

/** Plus Jakarta Sans where the client loads web fonts, the system font elsewhere. */
export const fontFamily =
  "'Plus Jakarta Sans', ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
