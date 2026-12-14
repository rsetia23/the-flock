"use client";

import { useState } from "react";
import type { YesterdayRecap as Recap } from "@/lib/api-types";
import { formatNumber } from "@/lib/game";
import { Sheep } from "./Sheep";
import { useShare } from "./useShare";

const SEEN_KEY = "flock-recap-seen";

const seen = (date: string) => {
  try {
    return localStorage.getItem(SEEN_KEY) === date;
  } catch {
    return false;
  }
};

/**
 * "Yesterday's final" card. Only mounted once /api/today has loaded
 * (client-side), so reading storage here can't cause a hydration mismatch.
 */
export function YesterdayRecap({ recap }: { recap: Recap }) {
  const [hidden, setHidden] = useState(() => seen(recap.date));
  const { state, shareSheet, share } = useShare();
  if (hidden) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(SEEN_KEY, recap.date);
    } catch {
      // Storage blocked: the card just shows again on the next visit.
    }
    setHidden(true);
  };

  const top = recap.topPercent;
  const cheer = top === null ? "" : top <= 10 ? " 🏆" : top <= 25 ? " 🎉" : "";

  return (
    <aside role="status" aria-label="Yesterday's final result" className="sticker flex items-start gap-3 px-4 py-3 md:px-5">
      <Sheep size={40} className="mt-0.5 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="font-display text-sm font-semibold text-label">Yesterday&apos;s final · Day {recap.puzzle}</p>
        <p className="font-display text-lg font-semibold leading-snug">
          {top !== null ? (
            <>
              You finished top {top}% of {formatNumber(recap.players)} sheep{cheer}
            </>
          ) : (
            <>The flock has settled.</>
          )}
        </p>
        <p className="text-muted leading-snug">
          Final score: {recap.total}/{recap.maxTotal}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          <button type="button" onClick={() => share(recap.shareText)} className="btn bg-card h-10 px-4 text-base">
            {state === "copied" ? "Copied!" : state === "shared" ? "Shared!" : shareSheet ? "Share final" : "Copy final"}
          </button>
          <span className="text-sm empty:hidden" role="status">
            {state === "failed" ? "Couldn't reach the clipboard." : null}
          </span>
        </div>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        title="Dismiss"
        className="-mr-1 -mt-0.5 h-9 w-9 shrink-0 rounded-full font-display text-xl font-bold text-muted hover:text-ink"
      >
        ×
      </button>
    </aside>
  );
}
