import { createFileRoute, redirect } from "@tanstack/react-router";

/** Web Share Target: text/links shared from other apps become a draft task. */
export const Route = createFileRoute("/share")({
  validateSearch: (s: Record<string, unknown>) => ({
    title: typeof s.title === "string" ? s.title : "",
    text: typeof s.text === "string" ? s.text : "",
    url: typeof s.url === "string" ? s.url : "",
  }),
  beforeLoad: ({ search }) => {
    // Many apps put the link inside `text`; avoid repeating it.
    const parts = [search.title, search.text, search.text.includes(search.url) ? "" : search.url].map((p) => p.trim()).filter(Boolean);
    const draft = [...new Set(parts)].join(" — ").slice(0, 140);
    throw redirect({ to: "/plan", search: { draft: draft || undefined } });
  },
});
