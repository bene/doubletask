import { defineHandler } from "nitro";
import { getQuery } from "nitro/h3";
import { fail } from "../../utils/http.ts";
import { userForToken } from "../../utils/tokens.ts";

/** Check a reset link before asking for a new password. The address lets password managers file the new one under the right account. */
export default defineHandler(async (event) => {
  const { token } = getQuery(event);
  const user = (await userForToken(token, "reset_password")) ?? fail(410, "This link has expired or was already used.");
  return { email: user.email };
});
