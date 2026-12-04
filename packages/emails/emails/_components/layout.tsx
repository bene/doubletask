import type { CSSProperties, ReactNode } from "react";
import { Button, Container, Head, Heading, Hr, Html, Img, Link, Preview, Section, Text } from "react-email";
import { dark, fontFamily, light } from "./theme.ts";

/** Props every email takes. */
export interface EmailBaseProps {
  /** The app's public URL, e.g. https://doubletask.app. */
  appUrl: string;
  /**
   * Where the logo and font are served from: `${appUrl}/email` (packages/web/public/email).
   * Defaults to /static, where the preview server serves emails/static (a link to that folder).
   */
  assetsUrl?: string;
}

// Clients without `prefers-color-scheme` support show the light design, which the inline styles set.
// The classes only exist for these overrides (Gmail renames classes, but keeps the inline styles).
const css = (assetsUrl: string) => /* css */ `
  @font-face {
    font-family: 'Plus Jakarta Sans';
    font-style: normal;
    font-weight: 200 800;
    font-display: swap;
    src: url(${assetsUrl}/plus-jakarta-sans.woff2) format('woff2');
  }
  :root { color-scheme: light dark; supported-color-schemes: light dark; }
  @media (max-width: 520px) {
    .dt-card > tbody > tr > td { padding: 28px 24px !important; }
  }
  @media (prefers-color-scheme: dark) {
    .dt-bg { background-color: ${dark.background} !important; }
    .dt-card { background-color: ${dark.surface} !important; border-color: ${dark.border} !important; box-shadow: none !important; }
    .dt-fg { color: ${dark.foreground} !important; }
    .dt-muted { color: ${dark.muted} !important; }
    .dt-accent { color: ${dark.accent} !important; }
    .dt-button { background-color: ${dark.accent} !important; color: ${dark.accentForeground} !important; }
    .dt-button-secondary { background-color: ${dark.accentSoft} !important; color: ${dark.accent} !important; }
    .dt-tile { background-color: ${dark.tile} !important; }
    .dt-badge { background-color: ${dark.accentSoft} !important; }
    .dt-hr { border-top-color: ${dark.separator} !important; }
  }
`;

export function EmailLayout({
  preview,
  appUrl,
  assetsUrl = "/static",
  footer,
  children,
}: EmailBaseProps & {
  /** The line inbox lists show after the subject. */
  preview: string;
  /** Why the recipient got this email, shown under the card. */
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <Html lang="en" dir="ltr">
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light dark" />
        <meta name="supported-color-schemes" content="light dark" />
        <style>{css(assetsUrl)}</style>
      </Head>
      <Preview>{preview}</Preview>
      <body className="dt-bg" style={{ margin: 0, padding: 0, backgroundColor: light.background }}>
        {/* Gmail drops the body's styles, so a full-width table carries the background and font too. */}
        <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} border={0} className="dt-bg" style={styles.page}>
          <tbody>
            <tr>
              <td>
                <Container style={{ maxWidth: "520px", padding: "40px 16px 48px" }}>
                  <Header appUrl={appUrl} assetsUrl={assetsUrl} />
                  <Section className="dt-card" style={styles.card}>
                    {children}
                  </Section>
                  <Footer appUrl={appUrl}>{footer}</Footer>
                </Container>
              </td>
            </tr>
          </tbody>
        </table>
      </body>
    </Html>
  );
}

/** The app's Logo component: the mark, then "Double" + "Task" in the accent color. */
function Header({ appUrl, assetsUrl }: { appUrl: string; assetsUrl: string }) {
  return (
    <Section style={{ paddingBottom: "24px" }} data-skip-in-text="true">
      <Link href={appUrl} style={{ textDecoration: "none" }}>
        <table role="presentation" cellPadding={0} cellSpacing={0} border={0}>
          <tbody>
            <tr>
              <td style={{ width: "32px", verticalAlign: "middle" }}>
                <Img src={`${assetsUrl}/logo.png`} width={32} height={32} alt="" />
              </td>
              <td className="dt-fg" style={styles.wordmark}>
                Double
                <span className="dt-accent" style={{ color: light.accent }}>
                  Task
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </Link>
    </Section>
  );
}

function Footer({ appUrl, children }: { appUrl: string; children: ReactNode }) {
  return (
    <Section style={{ padding: "24px 16px 0", textAlign: "center" }}>
      <Text className="dt-muted" style={{ ...styles.small, margin: "0 0 8px" }}>
        {children}
      </Text>
      <Text className="dt-muted" style={{ ...styles.small, margin: 0 }}>
        <Link href={appUrl} className="dt-muted" style={{ color: light.muted, fontWeight: 600, textDecoration: "none" }}>
          DoubleTask
        </Link>{" "}
        · Body doubling, digitalized.
      </Text>
    </Section>
  );
}

/** An emoji in a soft accent tile, like the icon tiles in the app. */
export function Badge({ emoji }: { emoji: string }) {
  return (
    <table role="presentation" cellPadding={0} cellSpacing={0} border={0} style={{ marginBottom: "24px" }} data-skip-in-text="true">
      <tbody>
        <tr>
          <td
            className="dt-badge"
            style={{
              width: "48px",
              height: "48px",
              borderRadius: "16px",
              backgroundColor: light.accentSoft,
              textAlign: "center",
              verticalAlign: "middle",
              fontSize: "24px",
              lineHeight: "48px",
            }}
          >
            {emoji}
          </td>
        </tr>
      </tbody>
    </table>
  );
}

export function Title({ children }: { children: ReactNode }) {
  return (
    <Heading className="dt-fg" style={styles.title}>
      {children}
    </Heading>
  );
}

export function Paragraph({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <Text className="dt-fg" style={{ ...styles.paragraph, ...style }}>
      {children}
    </Text>
  );
}

/** Secondary text: expiry, what to do if it wasn't you. */
export function Note({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <Text className="dt-muted" style={{ ...styles.small, fontSize: "14px", lineHeight: "22px", margin: "0 0 12px", ...style }}>
      {children}
    </Text>
  );
}

/** The email's action: a full-width button, like the forms in the app. */
export function ActionButton({
  href,
  variant = "primary",
  children,
}: {
  href: string;
  /** Secondary for an action most recipients won't need. */
  variant?: "primary" | "secondary";
  children: ReactNode;
}) {
  const secondary = variant === "secondary";
  return (
    <Section style={{ margin: "28px 0 20px" }}>
      <Button
        href={href}
        className={secondary ? "dt-button-secondary" : "dt-button"}
        style={{
          ...styles.button,
          ...(secondary && { backgroundColor: light.accentSoft, color: light.accent }),
        }}
      >
        {children}
      </Button>
    </Section>
  );
}

/** The action's URL spelled out, for clients that break the button. Left out of the plain-text version, which has the link already. */
export function LinkFallback({ href }: { href: string }) {
  return (
    <Section data-skip-in-text="true">
      <Hr className="dt-hr" style={{ borderTop: `1px solid ${light.separator}`, margin: "24px 0 20px" }} />
      <Text className="dt-muted" style={{ ...styles.small, margin: "0 0 8px" }}>
        Button not working? Paste this link into your browser:
      </Text>
      <Section className="dt-tile" style={{ backgroundColor: light.tile, borderRadius: "16px", padding: "12px 16px" }}>
        <Link
          href={href}
          className="dt-accent"
          style={{ ...styles.small, color: light.accent, wordBreak: "break-all", textDecoration: "none" }}
        >
          {href}
        </Link>
      </Section>
    </Section>
  );
}

const styles = {
  page: {
    backgroundColor: light.background,
    fontFamily,
    color: light.foreground,
    WebkitFontSmoothing: "antialiased",
  },
  wordmark: {
    paddingLeft: "8px",
    verticalAlign: "middle",
    fontSize: "18px",
    lineHeight: "24px",
    fontWeight: 700,
    letterSpacing: "-0.025em",
    color: light.foreground,
  },
  card: {
    backgroundColor: light.surface,
    border: `1px solid ${light.border}`,
    borderRadius: "28px",
    boxShadow: "0 2px 4px 0 rgba(0, 0, 0, 0.04), 0 1px 2px 0 rgba(0, 0, 0, 0.06)",
    padding: "40px 40px 36px",
  },
  title: {
    margin: "0 0 12px",
    fontSize: "28px",
    lineHeight: "34px",
    fontWeight: 800,
    letterSpacing: "-0.025em",
    color: light.foreground,
  },
  paragraph: {
    margin: "0 0 16px",
    fontSize: "16px",
    lineHeight: "26px",
    color: light.foreground,
  },
  small: {
    fontSize: "13px",
    lineHeight: "20px",
    color: light.muted,
  },
  button: {
    display: "block",
    boxSizing: "border-box",
    width: "100%",
    padding: "15px 24px",
    borderRadius: "999px",
    backgroundColor: light.accent,
    color: light.accentForeground,
    fontSize: "16px",
    lineHeight: "18px",
    fontWeight: 600,
    textAlign: "center",
  },
} satisfies Record<string, CSSProperties>;
