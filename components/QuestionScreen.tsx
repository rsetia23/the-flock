"use client";

import { useId, useState, type FormEvent } from "react";
import type { TodayQuestion } from "@/lib/api-types";
import { formatNumber } from "@/lib/game";
import { Sheep } from "./Sheep";

interface Props {
  question: TodayQuestion;
  submitting: boolean;
  error: string | null;
  onSubmit: (value: number) => void;
  /** A closed day played late (#20): the flock has already finished grazing. */
  late?: boolean;
}

const parseDigits = (text: string): number | null => {
  const digits = text.replace(/\D/g, "").slice(0, 15);
  return digits ? Number(digits) : null;
};

function Hill({ value }: { value: number | null }) {
  return (
    <div className="relative h-[136px] overflow-hidden rounded-[22px] border-[2.5px] border-ink bg-panel md:h-[210px]" aria-hidden>
      <svg viewBox="0 0 390 150" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <path d="M-10 118 Q 90 60 200 92 T 400 84 V 160 H -10 Z" className="hill-back fill-grass-light" />
        <path d="M-10 132 Q 110 82 215 108 T 400 112 V 160 H -10 Z" className="hill-front fill-grass stroke-ink" strokeWidth="2.5" />
      </svg>
      <div className="absolute right-[12%] top-4 h-8 w-8 rounded-full border-[2.5px] border-ink bg-sun md:top-6 md:h-11 md:w-11" />
      <div className="absolute bottom-[22px] left-1/2 -translate-x-[60%]">
        <div className="animate-bob absolute bottom-[58px] left-[46px] whitespace-nowrap rounded-2xl border-[2.5px] border-ink bg-card px-3 py-1.5 font-display text-base font-semibold shadow-sticker-sm">
          Baa... {value ? `${formatNumber(value)}?` : "?"}
          <span className="absolute -bottom-[9px] left-3 h-3.5 w-3.5 rotate-45 border-b-[2.5px] border-r-[2.5px] border-ink bg-card" />
        </div>
        <Sheep size={78} color="#FF8A3D" />
      </div>
    </div>
  );
}

export function QuestionScreen({ question, submitting, error, onSubmit, late = false }: Props) {
  const inputId = useId();
  const [value, setValue] = useState<number | null>(null);

  const inRange = value !== null && value >= question.min && value <= question.max;
  const rangeHint =
    value !== null && !inRange
      ? `Pick a number from ${formatNumber(question.min)} to ${formatNumber(question.max)}.`
      : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (value !== null && inRange && !submitting) onSubmit(value);
  };

  return (
    <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start md:gap-8">
      {/* Everything needed to play sits in one card, so the button stays on screen on small phones. */}
      <form onSubmit={submit} className="sticker flex flex-col px-5 py-4 md:px-7 md:py-6">
        <p className="font-display text-sm font-semibold text-label">{late ? "What did the flock say?" : "What will the flock say?"}</p>
        <h2 className="mt-1 font-display text-[22px] font-semibold leading-snug md:text-[28px]">{question.prompt}</h2>
        <p className="mt-2 text-sm text-muted">
          Don&apos;t guess the answer. Guess what <em>everyone else</em> {late ? "guessed" : "guesses"}.
        </p>

        <div className="mt-4 border-t-2 border-ink/10 pt-3">
          <label htmlFor={inputId} className="font-display text-sm font-semibold text-label">
            Your guess
          </label>
          <div className="mt-1 flex items-center gap-2 border-b-[2.5px] border-ink pb-1">
            <input
              id={inputId}
              inputMode="numeric"
              autoComplete="off"
              enterKeyHint="go"
              placeholder="0"
              value={value === null ? "" : formatNumber(value)}
              onChange={(e) => setValue(parseDigits(e.target.value))}
              className="focus-ring w-full min-w-0 rounded-md bg-transparent font-display text-[34px] font-bold tabular-nums outline-none placeholder:text-ink/25"
              aria-describedby={`${inputId}-hint`}
            />
            <span className="max-w-[40%] shrink-0 rounded-lg bg-ink/10 px-2.5 py-1 text-center font-display text-sm font-semibold leading-tight text-muted">
              {question.unit}
            </span>
          </div>
          <p id={`${inputId}-hint`} className="mt-2 min-h-5 text-sm font-semibold text-flag" role="alert">
            {error ?? rangeHint}
          </p>
        </div>

        <button type="submit" disabled={!inRange || submitting} className="btn btn-primary mt-2 h-14 text-xl">
          {submitting ? "Joining…" : late ? "Graze late" : "Join the flock"}
        </button>

        <p className="mt-3 text-center text-sm text-muted">
          {late
            ? `${formatNumber(question.guessCount)} sheep grazed here that day`
            : question.guessCount === 0
            ? "No sheep have grazed here yet today. Be the first!"
            : `${formatNumber(question.guessCount)} ${question.guessCount === 1 ? "sheep has" : "sheep have"} grazed here today`}
        </p>
      </form>

      {/* A companion: the sheep echoes your number. The full meadow is the payoff after you guess. */}
      <Hill value={value} />
    </div>
  );
}
