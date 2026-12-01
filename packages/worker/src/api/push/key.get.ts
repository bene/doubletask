import { defineHandler } from "nitro";
import { vapidKeys } from "../../utils/push.ts";

export default defineHandler(async () => ({ publicKey: (await vapidKeys()).publicKey }));
