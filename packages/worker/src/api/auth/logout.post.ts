import { defineHandler } from "nitro";
import { endSession } from "../../utils/auth.ts";

export default defineHandler(async (event) => {
  await endSession(event);
  return { ok: true };
});
