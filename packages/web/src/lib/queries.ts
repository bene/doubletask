import {
  CHEER_EMOJIS,
  describeRepeat,
  nextOccurrence,
  occursOn,
  type Activity,
  type DayBoard,
  type History,
  type Me,
  type Overview,
  type Repeat,
  type Series,
  type Task,
  type TaskStatus,
} from "@doubletask/shared";
import { toast } from "@heroui/react";
import { queryOptions, useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { api, ApiError, isQueued, type Queued } from "./api";
import { celebrate } from "./celebrate";
import { formatShortDate } from "./format";
import { addPending, applyPending, clearPending } from "./pending";
import { askServiceWorker, haptic, postToServiceWorker } from "./pwa";

export type Who = "me" | "buddy";

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: async () => {
    try {
      return await api<Me>("/me");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return null;
      throw err;
    }
  },
  staleTime: 5 * 60_000,
});

export const overviewQuery = queryOptions({
  queryKey: ["overview"],
  queryFn: async () => applyPending(await api<Overview>("/overview")),
  // Day boundaries & plan locks move with the clock, so refresh now and then.
  refetchInterval: 5 * 60_000,
});

export const historyQuery = (who: Who) =>
  queryOptions({ queryKey: ["history", who], queryFn: () => api<History>(`/history?who=${who}`) });

export const dayQuery = (who: Who, date: string) =>
  queryOptions({ queryKey: ["day", who, date], queryFn: () => api<DayBoard>(`/day?who=${who}&date=${date}`) });

export const seriesQuery = queryOptions({ queryKey: ["series"], queryFn: () => api<Series[]>("/series") });

export const activityQuery = queryOptions({
  queryKey: ["activity"],
  queryFn: () => api<Activity[]>("/activity"),
});

// ---------------------------------------------------------------------------
// Optimistic helpers
// ---------------------------------------------------------------------------

type BoardKey = "today" | "tomorrow";

function patchMyBoards(qc: QueryClient, fn: (board: DayBoard, key: BoardKey) => DayBoard) {
  qc.setQueryData<Overview>(overviewQuery.queryKey, (o) =>
    o ? { ...o, me: { ...o.me, today: fn(o.me.today, "today"), tomorrow: fn(o.me.tomorrow, "tomorrow") } } : o,
  );
}

const sortTasks = (tasks: Task[]) => [...tasks].sort((a, b) => a.position - b.position || a.createdAt - b.createdAt);

const isPerfect = (tasks: Task[]) => {
  const planned = tasks.filter((t) => !t.late);
  return planned.length > 0 && planned.every((t) => t.status === "done");
};

async function snapshot(qc: QueryClient) {
  await qc.cancelQueries({ queryKey: overviewQuery.queryKey });
  return qc.getQueryData<Overview>(overviewQuery.queryKey);
}

function onFailure(qc: QueryClient, previous: Overview | undefined, err: unknown) {
  if (previous) qc.setQueryData(overviewQuery.queryKey, previous);
  toast.danger(err instanceof Error ? err.message : "Something went wrong.");
}

const queuedNotice = () => toast("Saved offline", { description: "We'll sync it as soon as you're back online." });

/** Refetch after a write — unless it was queued offline (the refetch would only return stale cache). */
const refreshUnlessQueued = (qc: QueryClient, result: unknown) => {
  if (!isQueued(result)) void qc.invalidateQueries({ queryKey: overviewQuery.queryKey });
};

// ---------------------------------------------------------------------------
// Task mutations
// ---------------------------------------------------------------------------

export interface AddTaskInput {
  id: string;
  date: string;
  title: string;
  /** Make it a repeating task, starting on `date`. */
  repeat?: Repeat | null;
  /** Put a removed occurrence of a repeating task back (undo). */
  seriesId?: string | null;
}

/** A repeating task whose rule skips the day it was added for starts on its next day instead. */
const skipsFirstDay = (input: AddTaskInput) => !!input.repeat && !occursOn(input.repeat, input.date, input.date);

export function useAddTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AddTaskInput) => api<Task | Series | Queued>("/tasks", { body: input }),
    onMutate: async (input) => {
      const previous = await snapshot(qc);
      const now = Date.now();
      if (skipsFirstDay(input)) {
        const next = nextOccurrence(input.repeat!, input.date, input.date);
        toast(`“${input.title}” repeats ${describeRepeat(input.repeat!, input.date).replace(/^Every/, "every")}`, {
          description: next ? `It starts ${formatShortDate(next)}.` : undefined,
        });
        return { previous };
      }
      patchMyBoards(qc, (board) =>
        board.date !== input.date
          ? board
          : {
              ...board,
              tasks: [
                ...board.tasks,
                {
                  id: input.id,
                  date: input.date,
                  title: input.title,
                  status: "todo",
                  position: Math.max(0, ...board.tasks.map((t) => t.position)) + 1,
                  late: !board.editable,
                  seriesId: input.seriesId ?? null,
                  repeat: input.repeat ?? null,
                  carriedFrom: null,
                  carriedTo: null,
                  startedAt: null,
                  completedAt: null,
                  createdAt: now,
                },
              ],
            },
      );
      return { previous };
    },
    onSuccess: (result, input) => {
      if (!isQueued(result)) return;
      const me = qc.getQueryData<Overview>(overviewQuery.queryKey)?.me;
      const task = [...(me?.today.tasks ?? []), ...(me?.tomorrow.tasks ?? [])].find((t) => t.id === input.id);
      if (task) addPending({ kind: "add", task });
      queuedNotice();
    },
    onError: (err, _input, ctx) => onFailure(qc, ctx?.previous, err),
    onSettled: (result, _err, input) => {
      refreshUnlessQueued(qc, result);
      if (input.repeat) void qc.invalidateQueries({ queryKey: seriesQuery.queryKey });
    },
  });
}

export function useUpdateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...patch }: { id: string; status?: TaskStatus; title?: string; repeat?: Repeat | null }) =>
      api<Task | Queued>(`/tasks/${id}`, { method: "PATCH", body: patch }),
    onMutate: async (input) => {
      const previous = await snapshot(qc);
      const now = Date.now();
      const wasPerfect = previous ? isPerfect(previous.me.today.tasks) : false;
      patchMyBoards(qc, (board) => {
        if (!board.tasks.some((t) => t.id === input.id)) return board;
        return {
          ...board,
          tasks: board.tasks.map((t) => {
            if (t.id !== input.id) {
              // Starting a task pauses whatever else was in progress (mirrors the server).
              return input.status === "doing" && t.status === "doing" ? { ...t, status: "todo" } : t;
            }
            const next: Task = { ...t, title: input.title ?? t.title };
            if (input.repeat !== undefined) {
              next.repeat = input.repeat;
              if (!input.repeat) next.seriesId = null;
            }
            if (input.status && input.status !== t.status) {
              next.status = input.status;
              if (input.status === "doing") next.startedAt ??= now;
              if (input.status === "done") {
                next.startedAt ??= now;
                next.completedAt = now;
              } else next.completedAt = null;
            }
            return next;
          }),
        };
      });
      const after = qc.getQueryData<Overview>(overviewQuery.queryKey);
      if (input.status === "done") {
        if (!wasPerfect && after && isPerfect(after.me.today.tasks)) celebrate("perfect-day", after.me.streak.current + 1);
        else haptic(15);
      }
      return { previous };
    },
    onSuccess: (result, input) => {
      if (!isQueued(result)) return;
      addPending({ kind: "update", id: input.id, status: input.status, title: input.title, repeat: input.repeat, at: Date.now() });
      queuedNotice();
    },
    onError: (err, _input, ctx) => onFailure(qc, ctx?.previous, err),
    onSettled: (result, _err, input) => {
      refreshUnlessQueued(qc, result);
      void qc.invalidateQueries({ queryKey: ["history", "me"] });
      if (input.repeat !== undefined || input.title) void qc.invalidateQueries({ queryKey: seriesQuery.queryKey });
    },
  });
}

export function useDeleteTask() {
  const qc = useQueryClient();
  const add = useAddTask();
  return useMutation({
    mutationFn: (task: Task) => api<{ ok: true } | Queued>(`/tasks/${task.id}`, { method: "DELETE" }),
    onMutate: async (task) => {
      const previous = await snapshot(qc);
      patchMyBoards(qc, (board) => ({ ...board, tasks: board.tasks.filter((t) => t.id !== task.id) }));
      return { previous };
    },
    onSuccess: (res, task) => {
      if (isQueued(res)) addPending({ kind: "delete", id: task.id });
      const id = toast(`Removed “${task.title}”`, {
        description: task.seriesId ? "Just this once — it still repeats." : undefined,
        actionProps: {
          children: "Undo",
          variant: "tertiary",
          onPress: () => {
            add.mutate({ id: crypto.randomUUID(), date: task.date, title: task.title, seriesId: task.seriesId });
            toast.close(id);
          },
        },
      });
    },
    onError: (err, _task, ctx) => onFailure(qc, ctx?.previous, err),
    onSettled: (result) => refreshUnlessQueued(qc, result),
  });
}

export function useReorderTasks() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ids }: { date: string; ids: string[] }) => api("/tasks/reorder", { body: { ids } }),
    onMutate: async ({ date, ids }) => {
      const previous = await snapshot(qc);
      patchMyBoards(qc, (board) =>
        board.date !== date
          ? board
          : { ...board, tasks: sortTasks(board.tasks.map((t) => ({ ...t, position: ids.indexOf(t.id) + 1 }))) },
      );
      return { previous };
    },
    onError: (err, _input, ctx) => onFailure(qc, ctx?.previous, err),
    onSettled: () => qc.invalidateQueries({ queryKey: overviewQuery.queryKey }),
  });
}

// ---------------------------------------------------------------------------
// Repeating tasks
// ---------------------------------------------------------------------------

/** Change how a repeating task repeats, or stop it with `repeat: null`. */
export function useUpdateSeries() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...patch }: { id: string; repeat?: Repeat | null; title?: string }) =>
      patch.repeat === null ? api(`/series/${id}`, { method: "DELETE" }) : api(`/series/${id}`, { method: "PATCH", body: patch }),
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: seriesQuery.queryKey });
      const previous = qc.getQueryData<Series[]>(seriesQuery.queryKey);
      qc.setQueryData<Series[]>(seriesQuery.queryKey, (list) =>
        input.repeat === null
          ? list?.filter((s) => s.id !== input.id)
          : list?.map((s) =>
              s.id !== input.id
                ? s
                : { ...s, title: input.title ?? s.title, repeat: input.repeat ?? s.repeat },
            ),
      );
      return { previous };
    },
    onSuccess: (_res, input) => {
      if (input.repeat === null) toast("Stopped repeating", { description: "Tasks already on your list stay there." });
    },
    onError: (err, _input, ctx) => {
      if (ctx?.previous) qc.setQueryData(seriesQuery.queryKey, ctx.previous);
      toast.danger(err instanceof Error ? err.message : "Couldn't save that.");
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: seriesQuery.queryKey });
      void qc.invalidateQueries({ queryKey: overviewQuery.queryKey });
    },
  });
}

// ---------------------------------------------------------------------------
// Buddy interactions
// ---------------------------------------------------------------------------

export function useCheer() {
  return useMutation({
    mutationFn: (input: { emoji: (typeof CHEER_EMOJIS)[number]; taskId?: string }) => api("/cheer", { body: input }),
    onMutate: () => haptic([10, 30, 10]),
    onError: (err) => toast.danger(err instanceof Error ? err.message : "Couldn't send that cheer."),
  });
}

export function useNudge() {
  return useMutation({
    mutationFn: () => api("/nudge", { body: {} }),
    onSuccess: () => toast.success("Nudge sent ⏰"),
    onError: (err) => toast.warning(err instanceof Error ? err.message : "Couldn't nudge right now."),
  });
}

// ---------------------------------------------------------------------------
// Account
// ---------------------------------------------------------------------------

export function useSaveProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<Pick<Me, "name" | "timezone">> & { prefs?: Partial<Me["prefs"]> }) =>
      api<Me>("/me", { method: "PATCH", body: patch }),
    onSuccess: (me) => {
      qc.setQueryData(meQuery.queryKey, me);
      void qc.invalidateQueries({ queryKey: overviewQuery.queryKey });
    },
    onError: (err) => toast.danger(err instanceof Error ? err.message : "Couldn't save."),
  });
}

/** Email another confirmation link to the signed-in user. */
export function useResendVerification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api("/auth/resend-verification", { body: {} }),
    onSuccess: () => toast.success("Sent! Check your inbox", { description: "The link works for 24 hours." }),
    onError: (err) => {
      toast.warning(err instanceof Error ? err.message : "Couldn't send the email.");
      // Maybe it's confirmed already (in another tab, or on another device).
      void qc.invalidateQueries({ queryKey: meQuery.queryKey });
    },
  });
}

/**
 * Only once the server has ended the session: its cookie can't be removed from here, so offline this would
 * leave the browser signed in. Changes made offline that haven't synced yet are dropped, as in the iOS app.
 */
export async function signOut(qc: QueryClient) {
  await api("/auth/logout", { body: {} });
  await forgetSession(qc);
}

/** Delete the account (the server asks for the password again), then forget it on this device. */
export async function deleteAccount(qc: QueryClient, password: string) {
  await api("/me", { method: "DELETE", body: { password } });
  await forgetSession(qc);
}

/**
 * Forget what this browser holds for the account that was signed in: its cached data, and changes still
 * waiting to sync, which would otherwise go out as whoever signs in next. `next` is who's signed in now.
 */
export async function forgetSession(qc: QueryClient, next: Me | null = null) {
  clearPending();
  postToServiceWorker({ type: "CLEAR_API_CACHE" });
  await askServiceWorker({ type: "CLEAR_QUEUE" });
  qc.clear();
  qc.setQueryData(meQuery.queryKey, next);
}
