"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { TIERS } from "@/lib/game";
import { Flag } from "./Chrome";
import { Sheep } from "./Sheep";

const SEEN_KEY = "flock-seen-help";

function Row({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="flex h-8 w-9 shrink-0 items-center justify-center">{icon}</span>
      <span className="pt-1">{children}</span>
    </li>
  );
}

/**
 * "?" button in the header. Opens a rules sheet; with `autoOpen`, opens itself once on a first visit.
 * Pages that aren't the game (admin) pass `autoOpen={false}`, which also leaves the first-visit flag unset.
 */
export function HowToPlay({ autoOpen = true }: { autoOpen?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);

  const open = () => dialog.current?.showModal();
  const close = () => dialog.current?.close();

  useEffect(() => {
    if (!autoOpen) return;
    try {
      if (localStorage.getItem(SEEN_KEY)) return;
      localStorage.setItem(SEEN_KEY, "1");
    } catch {
      return; // Storage blocked: don't pop it up on every visit.
    }
    dialog.current?.showModal();
  }, [autoOpen]);

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-label="How to play"
        title="How to play"
        className="btn h-10 min-h-10 w-10 rounded-full bg-card p-0 font-display text-xl font-bold text-ink min-[360px]:h-11 min-[360px]:w-11"
      >
        ?
      </button>

      <dialog
        ref={dialog}
        aria-labelledby="how-to-play-title"
        // Click on the backdrop (outside the card) closes it.
        onClick={(e) => e.target === e.currentTarget && close()}
        className="sticker m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[440px] overflow-y-auto p-0 text-ink backdrop:bg-black/50"
      >
        {/* Focus lands on the sheet itself, not the close button, so no focus ring flashes on open. */}
        <div autoFocus tabIndex={-1} className="flex flex-col gap-4 p-5 outline-none md:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 id="how-to-play-title" className="font-display text-2xl font-bold">
              How to play
            </h2>
            <button type="button" onClick={close} aria-label="Close" className="btn h-10 w-10 rounded-full bg-card p-0 text-lg">
              ✕
            </button>
          </div>

          <p className="font-display text-lg font-semibold leading-snug">
            Don&rsquo;t guess the right answer. Guess what <span className="text-label">everyone else</span> guesses.
          </p>

          <ul className="flex flex-col gap-3 text-[15px] leading-snug">
            <Row icon={<span className="font-display text-xl font-bold">5</span>}>
              Every day there are 5 questions with a number for an answer. You get one guess each.
            </Row>
            <Row icon={<Sheep size={32} bell />}>
              You score by landing near the <b>flock</b>: the middle guess of everyone who played today.
            </Row>
            <Row icon={<Sheep size={32} color="#FF8A3D" />}>
              Right on the flock is 100 points. Half or double it is 50. Four times off (or more) is 0.
            </Row>
            <Row icon={<Flag size={18} />}>
              The real answer is shown after you guess, just for fun. It isn&rsquo;t scored.
            </Row>
          </ul>

          <div>
            <p className="mb-2 font-display font-semibold">Your rank on each question</p>
            <ul className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 text-[15px]">
              {TIERS.map((t) => (
                <li key={t.id} className="contents">
                  <span
                    aria-hidden
                    className="h-5 w-5 rounded-md border-2 border-ink"
                    style={{ background: t.color }}
                  />
                  <span>
                    <b className="font-semibold">{t.name}</b>{" "}
                    <span className="text-muted">{t.min === 100 ? "100" : `${t.min}+`}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <p className="text-[15px] leading-snug text-muted">
            The flock keeps moving as more people play, so scores settle at midnight Eastern, when a new day opens. Play
            every day to grow your 🧶 streak. Missed a day? Sign in to play it late from your past days: it&apos;s scored,
            but it won&apos;t count toward your streak.
          </p>

          <p className="text-[15px] leading-snug text-muted">
            No account needed: your streak is saved in this browser. Clearing your browsing data or playing in a private
            tab starts it over. To keep it on any device, tap the person button at the top and sign in with Google.
          </p>

          <button type="button" onClick={close} className="btn btn-primary w-full py-2.5 text-lg">
            Got it
          </button>
        </div>
      </dialog>
    </>
  );
}
