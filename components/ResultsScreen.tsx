"use client";

import { useState, useSyncExternalStore } from "react";
import type { ResultsResponse } from "@/lib/api-types";
import { EARLY_SHEEP_THRESHOLD, formatNumber, tierById } from "@/lib/game";
import { ScoreHill } from "./ScoreHill";
import { Sheep } from "./Sheep";
import { TierBadge } from "./TierBadge";

type CopyState = "idle" | "copied" | "shared" | "failed";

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

/** Phones with a share sheet get "Share"; everywhere else the button copies. */
const hasShareSheet = () =>
  window.matchMedia("(pointer: coarse)").matches && typeof navigator.share === "function";

const chip = "rounded-full border-[2.5px] border-ink bg-card px-3 py-1 font-display text-sm font-semibold shadow-sticker-sm";

export function ResultsScreen({ results }: { results: ResultsResponse }) {
  const [copy, setCopy] = useState<CopyState>("idle");
  // Only mounted after /api/results loads (client-side), so this can't cause a hydration mismatch.
  const [shareSheet] = useState(hasShareSheet);
  const overall = tierById(results.overallTier);

  const share = async () => {
    const text = results.shareText;
    if (shareSheet) {
      try {
        await navigator.share({ text });
        setCopy("shared");
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return; // user closed the sheet
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopy("copied");
    } catch {
      setCopy("failed");
    }
  };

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
          <p className="mt-3 text-xs text-muted">
            {results.early &&
              `The flock is still small, so ranks show once ${EARLY_SHEEP_THRESHOLD} sheep have grazed. `}
            Your score and rank can still shift as more sheep play today. Come back tomorrow to see where you finished.
          </p>
        )}
      </section>

      <ol className="sticker divide-y-2 divide-ink/10 px-3 py-1 md:col-start-2 md:row-span-3 md:row-start-1 md:px-4 md:py-2">
        {results.questions.map((q) => {
          const tier = tierById(q.tier);
          return (
            <li key={q.questionId} className="flex items-center gap-3 px-1 py-2.5">
              <Sheep size={40} color={q.voided ? "#E9E2CF" : tier.color} bell={!q.voided && tier.id === "herd"} />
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

      <section className="flex flex-col gap-3 md:col-start-1 md:row-start-2">
        <pre
          className="sticker whitespace-pre-wrap break-words px-5 py-3 text-center font-body text-base leading-relaxed"
          aria-label="Share text preview"
        >
          {results.shareText}
        </pre>
        <button type="button" onClick={share} className="btn btn-primary h-14 text-xl">
          {copy === "copied" ? "Copied!" : copy === "shared" ? "Shared!" : shareSheet ? "Share result" : "Copy result"}
        </button>
        <p className="text-center text-sm empty:hidden" role="status">
          {copy === "failed" ? "Couldn't reach the clipboard. Select the text above to copy it." : null}
        </p>
      </section>

      <p className="text-center text-muted md:col-start-1 md:row-start-3">
        Next flock gathers in <Countdown to={results.nextPuzzleAt} />
      </p>
    </div>
  );
}
