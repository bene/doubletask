import { createFileRoute, redirect } from "@tanstack/react-router";

/** Target of the `web+doubletask:` protocol handler, e.g. web+doubletask://join/ABC123 */
export const Route = createFileRoute("/join/")({
  validateSearch: (s: Record<string, unknown>): { link?: string } => ({ link: typeof s.link === "string" ? s.link : undefined }),
  beforeLoad: ({ search }) => {
    const code = search.link?.match(/([A-Z0-9]{6})\/?$/i)?.[1];
    throw code ? redirect({ to: "/join/$code", params: { code: code.toUpperCase() } }) : redirect({ to: "/" });
  },
});
