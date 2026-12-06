/**
 * Checks listing.md against App Store Connect's limits: every `### Field (limit)` heading's
 * code block must fit. Keywords also mustn't have spaces after commas, which waste characters.
 *
 *   deno task app-store:check
 */
const listing = await Deno.readTextFile(new URL("listing.md", import.meta.url));
const fields = listing.matchAll(/^### (.+?) \((\d+)\)\n(?:(?!```)[\s\S])*?```\n([\s\S]*?)\n```/gm);

let ok = true;
for (const [, name, limit, text] of fields) {
  // App Store Connect counts characters as the user sees them.
  const length = [...new Intl.Segmenter().segment(text!)].length;
  const over = length > Number(limit);
  if (over) ok = false;
  console.log(`${over ? "✗" : "✓"} ${name}: ${length}/${limit}`);
  if (name === "Keywords" && /,\s/.test(text!)) {
    ok = false;
    console.log("  ✗ Keywords have spaces after commas.");
  }
}
if (!ok) Deno.exit(1);
