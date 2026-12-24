import type { Repeat } from "./repeat.ts";

/** Also listed in the CHECK on tasks.status (worker/src/utils/db.ts). */
export type TaskStatus = "todo" | "doing" | "done";

export interface Task {
  id: string;
  date: string;
  title: string;
  status: TaskStatus;
  position: number;
  /** Added after the plan for its day was locked — doesn't count toward streaks. */
  late: boolean;
  /** The repeating task this is an occurrence of. */
  seriesId: string | null;
  /** How that repeating task repeats. */
  repeat: Repeat | null;
  /** Not finished on an earlier day, so it moved here: the first day it was planned for. */
  carriedFrom: string | null;
  /** On an unfinished past task: the day it moved on to. */
  carriedTo: string | null;
  startedAt: number | null;
  completedAt: number | null;
  createdAt: number;
}

export interface Prefs {
  notifyStart: boolean;
  notifyFinish: boolean;
  notifyCheer: boolean;
  notifyReminder: boolean;
}

export interface PublicUser {
  id: string;
  name: string;
  timezone: string;
  color: string;
  createdAt: number;
}

export interface Me extends PublicUser {
  email: string;
  /** False until the address is confirmed. Always true when the server can't send email, since there'd be no way to confirm it. */
  emailVerified: boolean;
  inviteCode: string;
  prefs: Prefs;
  buddy: PublicUser | null;
  pairedAt: number | null;
}

export interface DayBoard {
  date: string;
  tasks: Task[];
  /** Epoch ms at which the plan for this day locks (10 PM the evening before). */
  lockAt: number;
  /** Whether new planned tasks can still be added / removed. */
  editable: boolean;
}

export interface StreakInfo {
  current: number;
  longest: number;
  todayComplete: boolean;
  /** Streak is alive but today isn't complete yet. */
  atRisk: boolean;
}

export interface PersonOverview {
  user: PublicUser;
  today: DayBoard;
  tomorrow: DayBoard;
  streak: StreakInfo;
  online: boolean;
  /** When they last had the app open: while online, when they came online. Null if never recorded. */
  lastSeenAt: number | null;
}

export interface Overview {
  me: PersonOverview;
  buddy: PersonOverview | null;
  duoStreak: number;
  serverTime: number;
}

export interface DayStat {
  date: string;
  planned: number;
  done: number;
}

export interface History {
  user: PublicUser;
  today: string;
  days: DayStat[];
  streak: StreakInfo;
  totalDone: number;
  perfectDays: number;
}

/** A task still to do today, as the iOS home screen widgets list it. */
export interface WidgetTask {
  id: string;
  title: string;
  status: Exclude<TaskStatus, "done">;
  /** Added after the plan for its day was locked — doesn't count toward streaks. */
  late: boolean;
  /** Not finished on an earlier day, so it moved here: the first day it was planned for. */
  carriedFrom: string | null;
}

/** One person's slice of the iOS home screen widgets. */
export interface WidgetPerson {
  name: string;
  /** Their local date (each person's "today" follows their own time zone). */
  today: string;
  /** Planned tasks for today; extras don't count. */
  planned: number;
  done: number;
  /** Title of the task they're working on right now. */
  doing: string | null;
  /** Today's unfinished tasks, extras included: the one in progress first, then in the order of their list. */
  due: WidgetTask[];
  streak: number;
  /** Recent days, oldest first, for the calendar heatmap. */
  days: DayStat[];
}

/** Compact snapshot the widgets fetch on their own refresh schedule. */
export interface WidgetData {
  me: WidgetPerson;
  buddy: WidgetPerson | null;
  duoStreak: number;
  serverTime: number;
}

/** Also listed in the CHECK on activity.type (worker/src/utils/db.ts). */
export type ActivityType =
  | "task_started"
  | "task_finished"
  | "all_done"
  | "cheer"
  | "nudge"
  | "paired"
  | "unpaired";

export interface Activity {
  id: string;
  type: ActivityType;
  actorId: string;
  actorName: string;
  taskTitle: string | null;
  emoji: string | null;
  meta: { done?: number; total?: number; streak?: number } | null;
  createdAt: number;
  read: boolean;
}

export type ServerEvent =
  | { type: "hello"; userId: string }
  | { type: "tasks"; userId: string }
  | { type: "activity"; activity: Activity }
  | { type: "buddy" }
  | { type: "presence"; userId: string; online: boolean; lastSeenAt: number };

export const CHEER_EMOJIS = ["👏", "🔥", "💪", "🎉", "☕️", "🫶"] as const;
export type CheerEmoji = (typeof CHEER_EMOJIS)[number];

export const LIMITS = {
  titleMax: 140,
  tasksPerDay: 25,
  nameMax: 40,
  passwordMin: 8,
  /** How long a change made offline still counts as made when it was (see madeAt on the server). */
  offlineDays: 7,
} as const;
