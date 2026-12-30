"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { PastDayResponse, RevealResponse } from "@/lib/api-types";
import { formatGameDate, formatNumber, tierById } from "@/lib/game";
import { GoogleSignIn } from "./AccountCard";
import { Flag, Header, Screen } from "./Chrome";
import { FriendGuesses } from "./FriendGuesses";
import { Meadow } from "./Meadow";
import { Sheep } from "./Sheep";
import { TierBadge } from "./TierBadge";

type View = { kind: "loading" } | { kind: "missing" } | { kind: "error" } | { kind: "ready"; data: PastDayResponse };

const chip = "rounded-full border-[2.5px] border-ink bg-card px-3 py-1 font-display text-sm font-semibold shadow-sticker-sm";
const stepLink = "btn bg-card h-10 px-3 text-base";

function Figure({ label, value, unit, icon }: { label: string; value: number; unit: string; icon: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center">
      <span className="flex h-6 items-end" aria-hidden>
        {icon}
      </span>
      <span className="mt-0.5 font-display text-xs font-semibold text-muted">{label}</span>
      <span className="font-display text-lg font-bold tabular-nums leading-tight">{formatNumber(value)}</span>
      <span className="text-[11px] text-muted">{unit}</span>
    </div>
  );
}

function PastQuestion({ reveal }: { reveal: RevealResponse }) {
  const [open, setOpen] = useState(false);
  const tier = tierById(reveal.tier);
  return (
    // One card per row. On wide screens: the question on the left, the numbers on the right,
    // so each card is only as tall as its own content.
    <li className="sticker flex flex-col gap-3 px-5 py-4 md:grid md:grid-cols-[minmax(0,1fr)_22rem] md:items-center md:gap-x-8 md:px-6">
      <div className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-display text-sm font-semibold text-label">Pasture {reveal.position}</p>
            <p className="mt-0.5 font-semibold leading-snug">{reveal.prompt}</p>
          </div>
          <p className={`shrink-0 font-display leading-none ${reveal.voided ? "text-muted line-through" : ""}`}>
            <span className="text-[34px] font-bold tabular-nums">{reveal.score}</span>
            <span className="text-base font-semibold text-muted">/100</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {reveal.voided ? <span className={chip}>Voided</span> : <TierBadge tier={tier} />}
          {reveal.late && <span className={chip}>☾ Played late</span>}
          {!reveal.voided && reveal.percentile !== null && (
            <span className="text-sm text-muted">Closer than {reveal.percentile}% of sheep</span>
          )}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 rounded-2xl bg-sky/60 px-2 py-2.5">
        <Figure label="You" value={reveal.guess} unit={reveal.unit} icon={<Sheep size={26} color="#FF8A3D" />} />
        <Figure label="Flock" value={reveal.median} unit={reveal.unit} icon={<Sheep size={26} bell />} />
        <Figure label="Real answer" value={reveal.actual} unit={reveal.unit} icon={<Flag size={14} />} />
      </div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="self-start justify-self-start font-display text-sm font-semibold underline underline-offset-4 md:col-span-2"
      >
        {open ? "Hide the meadow" : `Show the meadow (${formatNumber(reveal.guessCount)} sheep)`}
      </button>
      {open && (
        <Meadow
          histogram={reveal.histogram}
          median={reveal.median}
          guess={reveal.guess}
          actual={reveal.actual}
          unit={reveal.unit}
          perfect={reveal.score === 100}
          friends={reveal.friends}
          className="md:col-span-2"
        />
      )}
      <FriendGuesses friends={reveal.friends} unit={reveal.unit} className="md:col-span-2" />
    </li>
  );
}

function Ready({ data }: { data: PastDayResponse }) {
  const { day } = data;
  const tier = day.tier ? tierById(day.tier) : null;
  const questions = [
    ...data.questions.map((q) => ({ position: q.position, reveal: q })),
    ...data.unanswered.map((position) => ({ position, reveal: null })),
  ].sort((a, b) => a.position - b.position);

  return (
    <>
      <section className="sticker px-5 py-4 md:px-6 md:py-5">
        <p className="font-display text-sm font-semibold text-label">
          Day {day.puzzle} · {formatGameDate(day.date)} · final
          {day.late > 0 && (day.late === day.answered ? " · played late" : ` · ${day.late} played late`)}
        </p>
        <p className="mt-1 font-display leading-none">
          <span className="text-[60px] font-bold tabular-nums">{day.total}</span>
          <span className="text-2xl font-semibold text-muted">/{day.maxTotal}</span>
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {tier ? <TierBadge tier={tier} /> : <span className={chip}>Half grazed: {day.answered} of 5</span>}
          {day.topPercent !== null && <span className={chip}>Top {day.topPercent}% that day</span>}
          {day.wouldHavePlaced !== null && <span className={chip}>Would have been top {day.wouldHavePlaced}%</span>}
        </div>
        {day.late > 0 && (
          <p className="mt-3 text-xs text-muted">Late plays are scored against that day&apos;s final flock, but don&apos;t count toward your streak, stats or rank.</p>
        )}
      </section>

      {data.playLate === "yes" && (
        <Link href={`/history/${day.date}/play`} className="btn btn-primary h-12 px-6 text-lg md:self-start">
          ☾ Finish this day late
        </Link>
      )}
      {data.playLate === "sign_in" && (
        <section className="sticker flex flex-col gap-3 px-5 py-4">
          <p className="font-semibold">Sign in to graze the pastures you missed. Late plays never change your streak.</p>
          <GoogleSignIn next={`/history/${day.date}/play`} />
        </section>
      )}

      <ol className="flex flex-col gap-3 md:gap-4" aria-label="That day's pastures">
        {questions.map(({ position, reveal }) =>
          reveal ? (
            <PastQuestion key={position} reveal={reveal} />
          ) : (
            <li key={position} className="flex items-center gap-3 rounded-[22px] border-2 border-dashed border-ink/25 px-5 py-4 text-muted">
              <Sheep size={36} className="opacity-50" />
              <p>
                <span className="font-display font-semibold">Pasture {position}</span> · not grazed
              </p>
            </li>
          ),
        )}
      </ol>

      <nav className="flex items-center justify-between gap-2" aria-label="Other days">
        {data.previous ? (
          <Link href={`/history/${data.previous}`} className={stepLink}>
            ‹ {formatGameDate(data.previous)}
          </Link>
        ) : (
          <span />
        )}
        {data.next && (
          <Link href={`/history/${data.next}`} className={stepLink}>
            {formatGameDate(data.next)} ›
          </Link>
        )}
      </nav>
    </>
  );
}

/** One past day in full, from the history page. Reads the date from the URL, so it renders inside Suspense. */
export function PastDay() {
  const { date } = useParams<{ date: string }>();
  const [view, setView] = useState<View>({ kind: "loading" });

  const load = useCallback(async () => {
    setView({ kind: "loading" });
    try {
      const res = await fetch(`/api/history/${encodeURIComponent(date)}`, { cache: "no-store" });
      if (res.status === 404) return setView({ kind: "missing" });
      if (!res.ok) return setView({ kind: "error" });
      setView({ kind: "ready", data: (await res.json()) as PastDayResponse });
    } catch {
      setView({ kind: "error" });
    }
  }, [date]);

  useEffect(() => {
    // Load the day from the API whenever the date in the URL changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  return (
    <Screen>
      <Header autoOpenHelp={false} />
      <Link href="/history" className="self-start font-display font-semibold underline underline-offset-4">
        ‹ Your past days
      </Link>

      {view.kind === "loading" && <PastDayLoading />}

      {view.kind === "missing" && (
        <div className="sticker flex flex-col items-center gap-3 px-5 py-8 text-center">
          <Sheep size={64} flip />
          <p className="font-display text-xl font-semibold">That day isn&apos;t in your history.</p>
          <p className="text-muted">A day shows up here once you&apos;ve played it and the pasture has closed at midnight.</p>
          <Link href={`/history/${encodeURIComponent(date)}/play`} className="btn bg-card h-12 px-6 text-lg">
            ☾ Missed it? Play it late
          </Link>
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

      {view.kind === "ready" && <Ready data={view.data} />}
    </Screen>
  );
}

export function PastDayLoading() {
  return (
    <div className="flex flex-col items-center gap-3 py-24 text-muted" role="status">
      <Sheep size={72} className="animate-bob" />
      <p className="font-display font-semibold">Fetching that day&apos;s flock…</p>
    </div>
  );
}
