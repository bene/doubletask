import { defineHandler } from "nitro";
import { get } from "../utils/db.ts";

// Health probe for the container (Docker HEALTHCHECK / Dokploy rollouts):
// only reports healthy once the SQLite database is reachable.
export default defineHandler(async () => {
  await get("SELECT 1");
  return { ok: true };
});
