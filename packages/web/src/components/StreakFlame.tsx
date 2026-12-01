import { Tooltip } from "@heroui/react";
import { Flame } from "lucide-react";
import type { StreakInfo } from "@doubletask/shared";
import { plural } from "../lib/format";

/** Compact streak indicator: flame lights up once the streak is alive. */
export function StreakFlame({ streak, name, size = "md" }: { streak: StreakInfo; name?: string; size?: "sm" | "md" }) {
  const alive = streak.current > 0;
  const tip = alive
    ? `${name ? `${name}'s` : "Your"} streak: ${plural(streak.current, "perfect day")}${streak.atRisk ? " — finish today to keep it going" : ""}`
    : `${name ? `${name} has` : "You have"} no streak yet — finish every planned task today to start one`;
  return (
    <Tooltip delay={250}>
      <Tooltip.Trigger>
        <span
          className={`inline-flex items-center gap-1 rounded-full font-bold tabular-nums ${
            size === "sm" ? "px-2 py-0.5 text-xs" : "px-2.5 py-1 text-sm"
          } ${alive ? "bg-flame/15 text-foreground" : "bg-default text-muted"}`}
          aria-label={tip}
        >
          <Flame
            className={`${size === "sm" ? "size-3.5" : "size-4"} ${alive ? "fill-flame text-flame" : ""} ${streak.atRisk ? "animate-pulse" : ""}`}
            aria-hidden
          />
          {streak.current}
        </span>
      </Tooltip.Trigger>
      <Tooltip.Content showArrow>{tip}</Tooltip.Content>
    </Tooltip>
  );
}
