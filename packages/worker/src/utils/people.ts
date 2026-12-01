import type { H3Event } from "nitro/h3";
import { requireUser } from "./auth.ts";
import { fail } from "./http.ts";
import { getBuddy, type UserRow } from "./users.ts";
import { getQuery } from "nitro/h3";

/** Resolve `?who=me|buddy` to a user the caller is allowed to see. */
export async function resolveWho(event: H3Event): Promise<{ me: UserRow; target: UserRow }> {
  const me = await requireUser(event);
  const who = getQuery(event).who;
  if (who !== "buddy") return { me, target: me };
  const buddy = await getBuddy(me);
  if (!buddy) fail(404, "You don't have a buddy yet.");
  return { me, target: buddy! };
}
