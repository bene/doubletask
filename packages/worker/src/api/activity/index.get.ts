import type { Activity } from "@doubletask/shared";
import { defineHandler } from "nitro";
import { requireUser } from "../../utils/auth.ts";
import { all } from "../../utils/db.ts";

interface Row {
  id: string;
  type: Activity["type"];
  actor_id: string;
  actor_name: string;
  task_title: string | null;
  emoji: string | null;
  meta: Activity["meta"];
  created_at: Date;
  read_at: Date | null;
}

export default defineHandler(async (event): Promise<Activity[]> => {
  const user = await requireUser(event);
  const rows = await all<Row>(
    `SELECT a.*, u.name AS actor_name FROM activity a JOIN users u ON u.id = a.actor_id
     WHERE a.user_id = $1 ORDER BY a.created_at DESC LIMIT 60`,
    user.id,
  );
  return rows.map((r) => ({
    id: r.id,
    type: r.type,
    actorId: r.actor_id,
    actorName: r.actor_name,
    taskTitle: r.task_title,
    emoji: r.emoji,
    meta: r.meta,
    createdAt: r.created_at.getTime(),
    read: r.read_at !== null,
  }));
});
