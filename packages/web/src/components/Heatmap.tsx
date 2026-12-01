import { addDays, type DayStat } from "@doubletask/shared";
import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { formatDate, formatShortDate } from "../lib/format";
import { heatColor, levelOf } from "../lib/heat";
import type { Who } from "../lib/queries";

const CELL = 13;
const GAP = 3;
/** As many week columns as fit the container (between ~4 months and a year). */
function useFittingWeeks(ref: RefObject<HTMLDivElement | null>) {
  const [weeks, setWeeks] = useState(26);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWeeks(Math.max(16, Math.min(53, Math.floor((el.clientWidth - 36) / (CELL + GAP)))));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return weeks;
}

function describe(date: string, d: DayStat | undefined, today: string) {
  const label = formatDate(date, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  if (date > today) return `${label}: upcoming`;
  if (!d || d.planned === 0) return `${label}: nothing planned`;
  if (d.done >= d.planned) return `${label}: all ${d.planned} done`;
  return `${label}: ${d.done} of ${d.planned} done`;
}

export function Heatmap({
  days,
  today,
  who,
  onSelect,
  selected,
}: {
  days: DayStat[];
  today: string;
  who: Who;
  onSelect?: (date: string) => void;
  selected?: string | null;
}) {
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const [hover, setHover] = useState<{ date: string; x: number; y: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const weeks = useFittingWeeks(wrapRef);

  // Columns are weeks starting Monday; the last column contains today.
  const todayDow = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7;
  const start = addDays(today, -todayDow - (weeks - 1) * 7);
  const columns = Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)));

  // Label a column when a month starts in it; label the first column too if there's room.
  const monthLabel = (date: string) => formatDate(date, { month: "short" });
  const months: { label: string; col: number }[] = [];
  columns.forEach((col, i) => {
    const first = col.find((date) => date.endsWith("-01"));
    if (first) months.push({ label: monthLabel(first), col: i });
  });
  if (!months.length || months[0]!.col >= 3) months.unshift({ label: monthLabel(columns[0]![0]!), col: 0 });

  const width = weeks * (CELL + GAP);

  return (
    <div className="relative" ref={wrapRef}>
      <div className="overflow-x-auto pb-1 [scrollbar-width:thin]" dir="ltr">
        <div className="flex min-w-max gap-2">
          <div className="grid shrink-0 pt-5 text-[10px] text-muted" style={{ gridTemplateRows: `repeat(7, ${CELL}px)`, rowGap: GAP }}>
            {["Mon", "", "Wed", "", "Fri", "", ""].map((d, i) => (
              <span key={i} className="leading-[13px]">
                {d}
              </span>
            ))}
          </div>
          <div>
            <div className="relative h-5 text-[10px] text-muted" style={{ width }}>
              {months.map((m) => (
                <span key={`${m.label}-${m.col}`} className="absolute top-0" style={{ left: m.col * (CELL + GAP) }}>
                  {m.label}
                </span>
              ))}
            </div>
            <div
              className="grid grid-flow-col"
              style={{ gridTemplateRows: `repeat(7, ${CELL}px)`, gridAutoColumns: CELL, gap: GAP }}
              role="grid"
              aria-label={`${who === "me" ? "Your" : "Your buddy's"} completion over the last ${weeks} weeks`}
              onMouseLeave={() => setHover(null)}
            >
              {columns.flat().map((date) => {
                const stat = byDate.get(date);
                const future = date > today;
                const level = levelOf(stat);
                const isToday = date === today;
                return (
                  <button
                    key={date}
                    type="button"
                    tabIndex={-1}
                    disabled={future}
                    aria-label={describe(date, stat, today)}
                    onClick={() => onSelect?.(date)}
                    onMouseEnter={(e) => {
                      const box = wrapRef.current!.getBoundingClientRect();
                      const r = e.currentTarget.getBoundingClientRect();
                      setHover({ date, x: r.left - box.left + r.width / 2, y: r.top - box.top });
                    }}
                    className={`rounded-[3px] transition-transform duration-100 enabled:cursor-pointer enabled:hover:scale-125 ${
                      future ? "opacity-0" : ""
                    } ${isToday ? "ring-2 ring-foreground/60 ring-offset-1 ring-offset-surface" : ""} ${
                      selected === date ? "ring-2 ring-foreground ring-offset-1 ring-offset-surface" : ""
                    }`}
                    style={{ width: CELL, height: CELL, background: heatColor(who, level) }}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {hover && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-overlay px-2.5 py-1.5 text-xs whitespace-nowrap text-overlay-foreground shadow-overlay"
          style={{ left: hover.x, top: hover.y - 6 }}
          role="tooltip"
        >
          <span className="font-semibold">{formatShortDate(hover.date)}</span>
          <span className="text-muted"> · {describe(hover.date, byDate.get(hover.date), today).split(": ")[1]}</span>
        </div>
      )}

      <HeatmapLegend who={who} />
    </div>
  );
}

export function HeatmapLegend({ who }: { who: Who }) {
  return (
    <div className="mt-3 flex flex-wrap items-center justify-end gap-x-4 gap-y-1 text-[11px] text-muted">
      <span className="flex items-center gap-1.5">
        <span className="size-[11px] rounded-[3px]" style={{ background: heatColor(who, 0) }} /> No plan
      </span>
      <span className="flex items-center gap-1">
        Less
        {[1, 2, 3, 4].map((l) => (
          <span key={l} className="size-[11px] rounded-[3px]" style={{ background: heatColor(who, l) }} />
        ))}
        All done
      </span>
    </div>
  );
}
