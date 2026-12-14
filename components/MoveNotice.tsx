"use client";

import { useEffect, useState } from "react";
import type { MoveNotice as MoveNoticeData } from "@/lib/api-types";
import { Sheep } from "./Sheep";

const DISMISSED_KEY = "flock-move-dismissed";
const MOVED_KEY = "flock-moved";

type Kind = "invite" | "moved" | "restored" | "not-found" | "hidden";

const read = (key: string) => {
  try {
    return localStorage.getItem(key) !== null;
  } catch {
    return false;
  }
};
const remember = (key: string) => {
  try {
    localStorage.setItem(key, "1");
  } catch {
    // Storage blocked: the notice just shows again next visit.
  }
};

/**
 * What to say, from the flags /migrate and the restore link leave in the URL.
 * Only mounted once /api/today has loaded (client-side), so reading the URL
 * and storage here can't cause a hydration mismatch.
 */
const initialKind = (): Kind => {
  const params = new URLSearchParams(window.location.search);
  const moved = params.get("moved") === "1";
  const restore = params.get("restore") === "1";
  if (moved) remember(MOVED_KEY);
  if (moved && restore) return "restored";
  if (moved) return "moved";
  if (restore) {
    remember(DISMISSED_KEY); // tapping again on this device wouldn't find anything either
    return "not-found";
  }
  return read(MOVED_KEY) || read(DISMISSED_KEY) ? "hidden" : "invite";
};


/** "The Flock has a new home" banner, shown for a while after the domain move. */
export function MoveNotice({ move }: { move: MoveNoticeData }) {
  const [kind, setKind] = useState<Kind>(initialKind);

  // Tidy the address bar: drop the one-time flags.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("moved") && !url.searchParams.has("restore")) return;
    url.searchParams.delete("moved");
    url.searchParams.delete("restore");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);

  if (kind === "hidden") return null;

  const dismiss = () => {
    remember(DISMISSED_KEY);
    setKind("hidden");
  };

  return (
    <aside
      role="status"
      aria-label="The Flock has moved"
      className="sticker flex items-start gap-3 px-4 py-3 md:px-5"
    >
      <Sheep size={40} className="mt-0.5 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {kind === "invite" && (
          <>
            <p className="font-display text-lg font-semibold leading-snug">
              The Flock has a new home! <span className="whitespace-nowrap">{move.newHost}</span>
            </p>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="text-muted">Played before?</span>
              <a href={move.restoreUrl} className="btn bg-accent px-4 text-on-accent">
                Bring back my streak
              </a>
            </p>
          </>
        )}
        {kind === "moved" && (
          <p className="font-display text-lg font-semibold leading-snug">
            The Flock has a new home at <span className="whitespace-nowrap">{move.newHost}</span>.{" "}
            {move.streak > 0 ? `Your ${move.streak}-day streak came with you!` : "Welcome!"}
          </p>
        )}
        {kind === "restored" && move.streak > 0 && (
          <p className="font-display text-lg font-semibold leading-snug">
            Welcome back! Your {move.streak}-day streak is here.
          </p>
        )}
        {(kind === "not-found" || (kind === "restored" && move.streak === 0)) && (
          <>
            <p className="font-display text-lg font-semibold leading-snug">
              Welcome! We couldn&apos;t find a streak on this device. Start playing daily to build one!
            </p>
            <p className="text-muted leading-snug">
              Played on another phone or computer? Open {move.newHost} there and tap &ldquo;Bring back my streak&rdquo;.
            </p>
          </>
        )}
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
