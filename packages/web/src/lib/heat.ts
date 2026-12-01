import type { DayStat } from "@doubletask/shared";
import type { Who } from "./queries";

const LEVEL_MIX = [0, 22, 45, 70, 100];

/** 0 = nothing planned, 1 = planned but nothing done, … 4 = every planned task done. */
export function levelOf(d: DayStat | undefined) {
  if (!d || d.planned === 0) return 0;
  const r = d.done / d.planned;
  if (r >= 1) return 4;
  if (r >= 0.5) return 3;
  if (r > 0) return 2;
  return 1;
}

/** One-hue sequential ramp mixed from the person's color toward the empty-cell surface. */
export const heatColor = (who: Who, level: number) =>
  level === 0
    ? "var(--heat-empty)"
    : `color-mix(in oklab, var(${who === "me" ? "--accent" : "--buddy"}) ${LEVEL_MIX[level]}%, var(--heat-empty))`;
