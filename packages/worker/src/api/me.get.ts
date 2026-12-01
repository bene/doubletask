import { defineHandler } from "nitro";
import { requireUser } from "../utils/auth.ts";
import { toMe } from "../utils/users.ts";

export default defineHandler(async (event) => toMe(await requireUser(event)));
