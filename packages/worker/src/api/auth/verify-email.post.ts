import { defineHandler } from "nitro";
import { publish } from "../../utils/bus.ts";
import { run } from "../../utils/db.ts";
import { body, fail } from "../../utils/http.ts";
import { userForToken } from "../../utils/tokens.ts";

/**
 * Confirm an address from the emailed link. Works signed out, in whatever browser the link opens in,
 * and the link keeps working until it expires, so opening it twice doesn't show an error.
 */
export default defineHandler(async (event) => {
  const { token } = await body<{ token: string }>(event);
  const user = (await userForToken(token, "verify_email")) ?? fail(410, "This link has expired or isn't valid anymore.");
  if (!user.email_verified_at) {
    await run("UPDATE users SET email_verified_at = $1 WHERE id = $2", new Date(), user.id);
    // Open apps refetch the profile and drop their "confirm your email" banner.
    publish([user.id], { type: "buddy" });
  }
  return { email: user.email };
});
