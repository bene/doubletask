import type { Overview, Repeat, Task, TaskStatus } from "@doubletask/shared";

/**
 * Writes the service worker queued while offline. They're re-applied on top of
 * any (possibly stale, cached) overview until the queue has been replayed, so
 * the UI never "forgets" what you did offline — even across reloads.
 */
export type PendingOp =
  | { kind: "add"; task: Task }
  | { kind: "update"; id: string; status?: TaskStatus; title?: string; repeat?: Repeat | null; at: number }
  | { kind: "delete"; id: string };

const KEY = "dt-pending-ops";

function load(): PendingOp[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

let ops = load();

export function addPending(op: PendingOp) {
  ops = [...ops, op];
  localStorage.setItem(KEY, JSON.stringify(ops));
}

export function clearPending() {
  ops = [];
  localStorage.removeItem(KEY);
}

export const hasPending = () => ops.length > 0;
export const pendingCount = () => ops.length;

function applyToTasks(tasks: Task[], date: string) {
  let next = tasks;
  for (const op of ops) {
    if (op.kind === "add" && op.task.date === date && !next.some((t) => t.id === op.task.id)) next = [...next, op.task];
    if (op.kind === "delete") next = next.filter((t) => t.id !== op.id);
    if (op.kind === "update") {
      next = next.map((t) => {
        if (t.id !== op.id) return op.status === "doing" && t.status === "doing" ? { ...t, status: "todo" } : t;
        const u: Task = { ...t, title: op.title ?? t.title };
        if (op.repeat !== undefined) u.repeat = op.repeat;
        if (op.status) {
          u.status = op.status;
          if (op.status !== "todo") u.startedAt ??= op.at;
          u.completedAt = op.status === "done" ? op.at : null;
        }
        return u;
      });
    }
  }
  return next;
}

export function applyPending(o: Overview): Overview {
  if (!ops.length) return o;
  return {
    ...o,
    me: {
      ...o.me,
      today: { ...o.me.today, tasks: applyToTasks(o.me.today.tasks, o.me.today.date) },
      tomorrow: { ...o.me.tomorrow, tasks: applyToTasks(o.me.tomorrow.tasks, o.me.tomorrow.date) },
    },
  };
}
