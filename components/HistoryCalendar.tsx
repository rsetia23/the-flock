"use client";

import Link from "next/link";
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
  | { kind: "missed"; playable: boolean }
  | { kind: "today" }
  | { kind: "none" }; // before launch or still to come

const cellOf = (
  date: GameDate,
  byDate: ReadonlyMap<GameDate, HistoryDay>,
  today: GameDate,
  playable: ReadonlySet<GameDate>,
): Cell => {
  const day = byDate.get(date);
  if (day) return { kind: "played", day };
  if (date === today) return { kind: "today" };
  if (date >= LAUNCH_DATE && date < today) return { kind: "missed", playable: playable.has(date) };
  return { kind: "none" };
};

function DayCell({ date, cell, isToday }: { date: GameDate; cell: Cell; isToday: boolean }) {
  const n = Number(date.slice(8));
  const ring = isToday ? "outline outline-[3px] outline-offset-2 outline-accent" : "";
  const base = `grid aspect-square w-full place-items-center rounded-xl font-display text-sm font-semibold tabular-nums ${ring}`;

  if (cell.kind === "played") {
    const { day } = cell;
    const tier = day.tier ? tierById(day.tier) : null;
    const label = `Day ${day.puzzle}, ${formatGameDate(date)}: ${day.total} of ${day.maxTotal}, ${
      tier ? tier.name : `half grazed, ${day.answered} of 5`
    }${day.late > 0 ? ", played late" : ""}`;
    return (
      <Link
        href={`/history/${date}`}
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
        {day.late > 0 && <Moon />}
      </Link>
    );
  }
  if (cell.kind === "missed" && cell.playable) {
    const label = `${formatGameDate(date)}: missed. Play it late`;
    return (
      <Link
        href={`/history/${date}/play`}
        aria-label={label}
        title={label}
        className={`${base} border-2 border-dashed border-ink/40 text-muted transition-transform hover:-translate-y-0.5 hover:border-ink hover:text-ink`}
      >
        {n}
      </Link>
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

/** Marks a day played late: after the pasture closed. */
function Moon({ className = "absolute -bottom-1.5 -right-1.5" }: { className?: string }) {
  return (
    <span
      className={`${className} grid h-4 w-4 place-items-center rounded-full border-2 border-ink bg-card text-[9px] leading-none text-ink`}
      aria-hidden
    >
      ☾
    </span>
  );
}

/**
 * Past days as a month calendar, each day in its tier's color. Missed days
 * show as dashed gaps, so a streak reads as an unbroken run. Tapping a played
 * day opens it in full; signed in, tapping a missed day plays it late (#20).
 * The list below has the same days and details, for screen readers: the
 * calendar is a visual summary.
 */
export function HistoryCalendar({
  days,
  today,
  playable,
  signedIn,
}: {
  days: readonly HistoryDay[];
  today: GameDate;
  playable: readonly GameDate[];
  signedIn: boolean;
}) {
  const last = monthOf(today);
  const first = monthOf(LAUNCH_DATE);
  const [month, setMonth] = useState(last);
  const byDate = new Map(days.map((d) => [d.date, d]));
  const canPlay = new Set(playable);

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
              <DayCell key={date} date={date} cell={cellOf(date, byDate, today, canPlay)} isToday={date === today} />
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
          <Moon className="" /> Played late
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded outline outline-2 outline-accent" aria-hidden /> Today
        </span>
      </p>
      <p className="mt-2 text-xs text-muted">
        {signedIn
          ? "Tap a missed day to play it late. Late plays are scored but never count toward your streak."
          : "Sign in to play the days you missed."}
      </p>
    </section>
  );
}
