"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { HistoryDay, HistoryResponse } from "@/lib/api-types";
import { formatGameDate, tierById } from "@/lib/game";
import { AccountCard } from "./AccountCard";
import { Header, Screen } from "./Chrome";
import { HistoryCalendar } from "./HistoryCalendar";
import { Sheep } from "./Sheep";

type View = { kind: "loading" } | { kind: "error" } | { kind: "ready"; history: HistoryResponse };

const chip = "rounded-full border-[2.5px] border-ink bg-card px-3 py-1 font-display text-sm font-semibold shadow-sticker-sm";

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

function Stat({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="flex flex-col">
      <span className="font-display text-sm font-semibold text-label">{label}</span>
      <span className="font-display text-2xl font-bold tabular-nums leading-tight">{value}</span>
      {detail && <span className="text-xs text-muted">{detail}</span>}
    </div>
  );
}

function DayRow({ day }: { day: HistoryDay }) {
  const tier = day.tier ? tierById(day.tier) : null;
  return (
    <li>
      <Link href={`/history/${day.date}`} className="flex items-center gap-3 px-1 py-2.5 hover:bg-ink/5">
        <Sheep size={40} color={tier?.color ?? "#E9E2CF"} bell={tier?.id === "herd"} className={tier ? "" : "opacity-60"} />
        <div className="min-w-0 flex-1">
          <p className="font-display text-[15px] font-semibold leading-tight">
            Day {day.puzzle} <span className="font-body text-sm font-normal text-muted">· {formatGameDate(day.date)}</span>
          </p>
          <p className="truncate text-xs text-muted">
            {tier ? tier.name : `Half grazed: ${day.answered} of 5 pastures`}
            {day.late > 0 && (day.late === day.answered ? " · ☾ played late" : ` · ☾ ${day.late} late`)}
            {day.topPercent !== null && ` · top ${day.topPercent}%`}
          </p>
        </div>
        <span className={`font-display text-xl font-bold tabular-nums ${tier ? "" : "text-muted"}`}>
          {day.total}
          <span className="text-sm font-semibold text-muted">/{day.maxTotal}</span>
        </span>
        <span className="font-display text-lg font-bold text-muted" aria-hidden>
          ›
        </span>
      </Link>
    </li>
  );
}

export function History() {
  const [view, setView] = useState<View>({ kind: "loading" });

  const load = useCallback(async () => {
    setView({ kind: "loading" });
    try {
      const res = await fetch("/api/history", { cache: "no-store" });
      if (!res.ok) return setView({ kind: "error" });
      setView({ kind: "ready", history: (await res.json()) as HistoryResponse });
    } catch {
      setView({ kind: "error" });
    }
  }, []);

  useEffect(() => {
    // Initial load of the player's history from the API.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  return (
    <Screen>
      <Header autoOpenHelp={false} />

      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-2xl font-bold md:text-3xl">Your past days</h2>
        <Link href="/" className="btn bg-card h-10 px-4 text-base">
          Today&apos;s flock
        </Link>
      </div>

      <AccountCard streak={view.kind === "ready" ? view.history.streak : null} />

      {view.kind === "loading" && (
        <div className="flex flex-col items-center gap-3 py-24 text-muted" role="status">
          <Sheep size={72} className="animate-bob" />
          <p className="font-display font-semibold">Counting the sheep…</p>
        </div>
      )}

      {view.kind === "error" && (
        <div className="sticker flex flex-col items-center gap-3 px-5 py-8 text-center">
          <Sheep size={64} flip />
          <p className="font-semibold">Couldn&apos;t reach the pasture. Check your connection.</p>
          <button type="button" className="btn bg-sky px-5" onClick={() => void load()}>
            Try again
          </button>
        </div>
      )}

      {view.kind === "ready" && view.history.days.length === 0 && (
        <div className="sticker flex flex-col items-center gap-3 px-5 py-8 text-center">
          <Sheep size={64} />
          <p className="font-display text-xl font-semibold">No finished days yet.</p>
          <p className="text-muted">
            A day shows up here once the pasture closes at midnight New York time, with your final score and rank.
          </p>
          {view.history.streak > 0 && <span className={chip}>🧶 {days(view.history.streak)} of wool so far</span>}
          <Link href="/" className="btn btn-primary h-12 px-6 text-lg">
            Play today
          </Link>
          {view.history.playable.length > 0 && (
            <Link href={`/history/${view.history.playable[0]}/play`} className="btn bg-card h-12 px-6 text-lg">
              ☾ Play a day you missed
            </Link>
          )}
        </div>
      )}

      {view.kind === "ready" && view.history.days.length > 0 && <Ready history={view.history} />}
    </Screen>
  );
}

function Ready({ history }: { history: HistoryResponse }) {
  return (
    <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start md:gap-x-8">
      <div className="flex flex-col gap-4">
        <section className="sticker flex flex-col gap-4 px-5 py-4 md:px-6 md:py-5">
          <p className="font-display leading-none">
            <span className="text-[60px] font-bold tabular-nums">{history.streak}</span>
            <span className="ml-2 text-2xl font-semibold text-muted">🧶 {history.streak === 1 ? "day" : "days"} of wool</span>
          </p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
            <Stat label="Longest streak" value={days(history.longestStreak)} />
            <Stat label="Days played" value={String(history.played)} />
            <Stat label="Average" value={history.average === null ? "–" : String(history.average)} />
            <Stat
              label="Best day"
              value={history.best ? String(history.best.total) : "–"}
              detail={history.best ? `Day ${history.best.puzzle} · ${formatGameDate(history.best.date)}` : undefined}
            />
          </div>
          <p className="text-xs text-muted">
            Final scores only: a day joins your history once the pasture closes at midnight New York time. Days played
            late don&apos;t count toward your streak or these stats.
          </p>
        </section>

        <HistoryCalendar days={history.days} today={history.today} playable={history.playable} signedIn={history.signedIn} />
      </div>

      <ol className="sticker divide-y-2 divide-ink/10 px-3 py-1 md:px-4 md:py-2" aria-label="Past days, newest first">
        {history.days.map((day) => (
          <DayRow key={day.date} day={day} />
        ))}
      </ol>
    </div>
  );
}
