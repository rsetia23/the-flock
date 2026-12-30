"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import type { ResultsResponse } from "@/lib/api-types";
import { EARLY_SHEEP_THRESHOLD, formatNumber, tierById } from "@/lib/game";
import { GoogleSignIn, useAccount } from "./AccountCard";
import { FriendsBoard } from "./FriendsBoard";
import { ScoreHill } from "./ScoreHill";
import { Sheep } from "./Sheep";
import { TierBadge } from "./TierBadge";
import { useShare } from "./useShare";
import { SuggestQuestion } from "./SuggestQuestion";

const pad = (n: number) => String(n).padStart(2, "0");

/** A clock that ticks every second; null during server render. */
const subscribeClock = (tick: () => void) => {
  const t = setInterval(tick, 1000);
  return () => clearInterval(t);
};
const clockNow = () => Math.floor(Date.now() / 1000);
const noClock = () => null;

function Countdown({ to }: { to: string }) {
  const now = useSyncExternalStore(subscribeClock, clockNow, noClock);
  if (now === null) return <span className="tabular-nums">--:--:--</span>;
  const left = Math.max(0, Math.floor(new Date(to).getTime() / 1000) - now);
  if (left === 0) {
    return (
      <button type="button" onClick={() => location.reload()} className="font-bold underline">
        A new flock is waiting. Play now
      </button>
    );
  }
  return (
    <span className="font-display font-semibold tabular-nums" aria-live="off">
      {pad(Math.floor(left / 3600))}:{pad(Math.floor((left % 3600) / 60))}:{pad(left % 60)}
    </span>
  );
}

const chip = "rounded-full border-[2.5px] border-ink bg-card px-3 py-1 font-display text-sm font-semibold shadow-sticker-sm";

export function ResultsScreen({ results }: { results: ResultsResponse }) {
  const { state: copy, shareSheet, share } = useShare();
  const [account] = useAccount();
  const overall = tierById(results.overallTier);

  return (
    <div className="flex flex-col gap-4 md:grid md:items-start md:gap-x-8 md:gap-y-5 md:grid-cols-2 md:grid-rows-[auto_auto_1fr]">
      <section className="sticker px-5 py-4 md:col-start-1 md:row-start-1 md:px-6 md:py-5">
        <p className="font-display text-sm font-semibold text-label">Day {results.puzzle} · today&apos;s flock</p>
        <p className="mt-1 font-display leading-none">
          <span className="text-[60px] font-bold tabular-nums">{results.total}</span>
          <span className="text-2xl font-semibold text-muted">/{results.maxTotal}</span>
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <TierBadge tier={overall} />
          <span className={chip}>{results.topPercent !== null ? `Top ${results.topPercent}% today` : "Early sheep"}</span>
          <span className={chip}>
            🧶 {results.streak} {results.streak === 1 ? "day" : "days"} of wool
          </span>
        </div>
        {results.hill && results.topPercent !== null && (
          <ScoreHill hill={results.hill} total={results.total} maxTotal={results.maxTotal} topPercent={results.topPercent} />
        )}
        {!results.locked && (
          <div className="mt-3 text-xs text-muted">
            {results.early && (
              <p>Early flock: scores move a lot, and ranks show once {EARLY_SHEEP_THRESHOLD} sheep have played.</p>
            )}
            <p>Live score · final at midnight ET.</p>
          </div>
        )}
      </section>

      {/* Share sits right under the score: on a phone it comes before the per-question list. */}
      <section className="flex flex-col gap-3 md:col-start-1 md:row-start-2">
        <button type="button" onClick={() => share(results.shareText)} className="btn btn-primary h-14 text-xl">
          {copy === "copied" ? "Copied!" : copy === "shared" ? "Shared!" : shareSheet ? "Share your score" : "Copy your score"}
        </button>
        <p className="text-center text-sm empty:hidden" role="status">
          {copy === "failed" ? "Couldn't reach the clipboard. Select the text below to copy it." : null}
        </p>
        <pre
          className="sticker whitespace-pre-wrap break-words px-5 py-3 text-center font-body text-sm leading-relaxed"
          aria-label="Share text preview"
        >
          {results.shareText}
        </pre>
      </section>

      <div className="flex flex-col gap-4 md:col-start-2 md:row-span-3 md:row-start-1 md:gap-5">
      <ol className="sticker divide-y-2 divide-ink/10 px-3 py-1 md:px-4 md:py-2">
        {results.questions.map((q) => {
          const tier = tierById(q.tier);
          return (
            <li key={q.questionId} className="flex items-center gap-3 px-1 py-2.5">
              <Sheep
                size={40}
                color={q.voided ? "#E9E2CF" : tier.color}
                bell={!q.voided && tier.id === "herd"}
              />
              <div className="min-w-0 flex-1">
                <p className="font-display text-[15px] font-semibold leading-tight">
                  {q.voided ? "Voided" : tier.name}
                </p>
                <p className="truncate text-xs text-muted">
                  {formatNumber(q.guess)} {q.unit} · {q.prompt}
                </p>
              </div>
              <span className={`font-display text-xl font-bold tabular-nums ${q.voided ? "text-muted line-through" : ""}`}>
                {q.score}
              </span>
            </li>
          );
        })}
      </ol>
      {results.friends && <FriendsBoard board={results.friends} maxTotal={results.maxTotal} locked={results.locked} />}
      </div>

      <div className="flex flex-col items-center gap-2 text-center text-muted md:col-start-1 md:row-start-3">
        <p>
          Next flock gathers in <Countdown to={results.nextPuzzleAt} />
        </p>
        <Link href="/history" className="font-display font-semibold text-ink underline underline-offset-4">
          See your past days
        </Link>
        {account && !account.signedIn && (
          <div className="mt-2 flex flex-col items-center gap-2">
            <p className="text-sm">Keep your streak on any device and play with friends:</p>
            <GoogleSignIn label="Save your streak with Google" />
          </div>
        )}
        <SuggestQuestion className="mt-4" />
      </div>
    </div>
  );
}
