"use client";

import { useState } from "react";
import type { HistoryDay } from "@/lib/api-types";
import {
  LAUNCH_DATE,
  addMonths,
  formatGameDate,
  formatMonth,
  monthGrid,
  monthOf,
  tierById,
  type GameDate,
} from "@/lib/game";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
const HALF = "#E9E2CF";

const navButton =
  "grid h-9 w-9 place-items-center rounded-full border-[2.5px] border-ink bg-card font-display text-lg font-bold shadow-sticker-sm disabled:opacity-30 disabled:shadow-none";

type Cell =
  | { kind: "played"; day: HistoryDay }
  | { kind: "missed" }
  | { kind: "today" }
  | { kind: "none" }; // before launch or still to come

const cellOf = (date: GameDate, byDate: ReadonlyMap<GameDate, HistoryDay>, today: GameDate): Cell => {
  const day = byDate.get(date);
  if (day) return { kind: "played", day };
  if (date === today) return { kind: "today" };
  if (date >= LAUNCH_DATE && date < today) return { kind: "missed" };
  return { kind: "none" };
};

function DayCell({ date, cell, isToday, onPick }: {
  date: GameDate;
  cell: Cell;
  isToday: boolean;
  onPick: (date: GameDate) => void;
}) {
  const n = Number(date.slice(8));
  const ring = isToday ? "outline outline-[3px] outline-offset-2 outline-accent" : "";
  const base = `grid aspect-square w-full place-items-center rounded-xl font-display text-sm font-semibold tabular-nums ${ring}`;

  if (cell.kind === "played") {
    const { day } = cell;
    const tier = day.tier ? tierById(day.tier) : null;
    const label = `Day ${day.puzzle}, ${formatGameDate(date)}: ${day.total} of ${day.maxTotal}, ${
      tier ? tier.name : `half grazed, ${day.answered} of 5`
    }`;
    return (
      <button
        type="button"
        onClick={() => onPick(date)}
        aria-label={label}
        title={label}
        className={`${base} relative border-[2.5px] border-ink shadow-sticker-sm transition-transform hover:-translate-y-0.5 ${tier ? "" : "border-dashed"}`}
        style={{
          background: tier?.color ?? HALF,
          color: tier?.id === "herd" ? "#FFFDF7" : "#23301F",
          opacity: tier ? 1 : 0.75,
        }}
      >
        {n}
        {/* The herd's wool is the dark card color in dark mode: its bell keeps it visible in both themes. */}
        {tier?.id === "herd" && (
          <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-ink bg-bell" aria-hidden />
        )}
      </button>
    );
  }
  if (cell.kind === "missed") {
    return (
      <span className={`${base} border-2 border-dashed border-ink/25 text-muted`} title={`${formatGameDate(date)}: missed`}>
        {n}
      </span>
    );
  }
  if (cell.kind === "today") {
    return (
      <span className={`${base} border-2 border-ink/25 text-ink`} title={`${formatGameDate(date)}: today, in your history after midnight`}>
        {n}
      </span>
    );
  }
  return <span className={`${base} text-muted/40`}>{n}</span>;
}

/**
 * Past days as a month calendar, each day in its tier's color. Missed days
 * show as dashed gaps, so a streak reads as an unbroken run. Tapping a day
 * jumps to its row in the list, which holds the details (and is what screen
 * readers use: the calendar is a visual summary).
 */
export function HistoryCalendar({ days, today, onPick }: {
  days: readonly HistoryDay[];
  today: GameDate;
  onPick: (date: GameDate) => void;
}) {
  const last = monthOf(today);
  const first = monthOf(LAUNCH_DATE);
  const [month, setMonth] = useState(last);
  const byDate = new Map(days.map((d) => [d.date, d]));

  return (
    <section className="sticker px-4 py-4 md:px-5" aria-label="Calendar of past days">
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          className={navButton}
          onClick={() => setMonth(addMonths(month, -1))}
          disabled={month <= first}
          aria-label="Previous month"
        >
          ‹
        </button>
        <h3 className="font-display text-lg font-bold" aria-live="polite">
          {formatMonth(month)}
        </h3>
        <button
          type="button"
          className={navButton}
          onClick={() => setMonth(addMonths(month, 1))}
          disabled={month >= last}
          aria-label="Next month"
        >
          ›
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1.5 min-[380px]:gap-2">
        {WEEKDAYS.map((d, i) => (
          <span key={i} className="text-center font-display text-xs font-semibold text-label" aria-hidden>
            {d}
          </span>
        ))}
        {monthGrid(month)
          .flat()
          .map((date, i) =>
            date ? (
              <DayCell key={date} date={date} cell={cellOf(date, byDate, today)} isToday={date === today} onPick={onPick} />
            ) : (
              <span key={`pad-${i}`} aria-hidden />
            ),
          )}
      </div>

      <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded border-2 border-dashed border-ink/25" aria-hidden /> Missed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded border-2 border-dashed border-ink opacity-75" style={{ background: HALF }} aria-hidden />
          Half grazed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded outline outline-2 outline-accent" aria-hidden /> Today
        </span>
      </p>
    </section>
  );
}
