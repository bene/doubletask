import { isValidDate } from "@doubletask/shared";
import { defineHandler, getQuery } from "nitro/h3";
import { fail } from "../utils/http.ts";
import { resolveWho } from "../utils/people.ts";
import { syncDays } from "../utils/sync.ts";
import { dayBoard } from "../utils/tasks.ts";

export default defineHandler(async (event) => {
  const { target } = await resolveWho(event);
  const date = getQuery(event).date;
  if (!isValidDate(date)) fail(400, "Invalid date.");
  await syncDays(target);
  return dayBoard(target, date as string);
});
