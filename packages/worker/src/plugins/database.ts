import { definePlugin } from "nitro";
import { closeDatabase } from "../utils/db.ts";

/** Close the database when the server stops, so PGlite shuts down cleanly and Postgres connections are released. */
export default definePlugin((nitroApp) => {
  nitroApp.hooks.hook("close", closeDatabase);
});
