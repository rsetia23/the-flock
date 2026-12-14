import type { CSSProperties, ReactNode } from "react";
import type { RevealResponse } from "@/lib/api-types";
import { EARLY_SHEEP_THRESHOLD, SCORE_THRESHOLD, formatNumber, tierById } from "@/lib/game";
import { Flag } from "./Chrome";
import { Meadow } from "./Meadow";
import { Sheep } from "./Sheep";
import { TierBadge } from "./TierBadge";

interface Props {
  reveal: RevealResponse;
  last: boolean;
  onNext: () => void;
}

function Stat({ label, value, unit, icon }: { label: string; value: number; unit: string; icon: ReactNode }) {
  return (
    <div className="sticker flex flex-col items-center px-2 py-2.5 text-center" style={{ borderRadius: 18 }}>
      <span className="flex h-7 items-end justify-center" aria-hidden>
        {icon}
      </span>
      <span className="mt-1 font-display text-xs font-semibold text-muted">{label}</span>
      <span className="mt-0.5 font-display text-xl font-bold tabular-nums leading-tight">{formatNumber(value)}</span>
      <span className="text-[11px] text-muted">{unit}</span>
    </div>
  );
}

export function RevealScreen({ reveal, last, onNext }: Props) {
  const tier = reveal.tier === null ? null : tierById(reveal.tier);
  const guesses = `${formatNumber(reveal.guessCount)} ${reveal.guessCount === 1 ? "guess" : "guesses"}`;
  const perfect = reveal.score === 100;

  return (
    <div className="flex flex-col gap-4 md:grid md:items-start md:gap-x-8 md:gap-y-5 md:grid-cols-[5fr_7fr] md:grid-rows-[auto_auto_1fr]">
      <section className="sticker px-5 py-4 md:col-start-1 md:row-start-1 md:px-6 md:py-5">
        <p className="line-clamp-2 text-sm text-muted">{reveal.prompt}</p>
        <div className="mt-2 flex items-end justify-between gap-3">
          <p className="animate-pop font-display leading-none" style={{ "--d": "100ms" } as CSSProperties}>
            <span className="text-[56px] font-bold tabular-nums">{reveal.score ?? "?"}</span>
            <span className="text-xl font-semibold text-muted">/100</span>
          </p>
          {tier && <TierBadge tier={tier} />}
        </div>
        <p className="mt-3 font-semibold">
          {reveal.voided
            ? "This question was voided. It won't count toward today's total."
            : reveal.score === null
              ? `Early sheep! Only ${guesses} so far. Your score lands once ${SCORE_THRESHOLD} sheep have grazed.`
              : reveal.percentile !== null
                ? `Closer than ${reveal.percentile}% of sheep`
                : `Early sheep! Only ${guesses} so far. Percentiles appear at ${EARLY_SHEEP_THRESHOLD}.`}
        </p>
        {reveal.score === null ? (
          <p className="mt-1 text-xs text-muted">Check back later today, or see your final score here tomorrow.</p>
        ) : reveal.provisional && (
          <p className="mt-1 text-xs text-muted">Can still shift as more sheep play today.</p>
        )}
      </section>

      <Meadow
        histogram={reveal.histogram}
        median={reveal.median}
        guess={reveal.guess}
        actual={reveal.actual}
        unit={reveal.unit}
        perfect={perfect}
        className="md:col-start-2 md:row-span-3 md:row-start-1"
      />

      <div className="grid grid-cols-3 gap-2.5 md:col-start-1 md:row-start-2">
        <Stat label="You" value={reveal.guess} unit={reveal.unit} icon={<Sheep size={30} color="#FF8A3D" />} />
        <Stat label="Flock" value={reveal.median} unit={reveal.unit} icon={<Sheep size={30} bell />} />
        <Stat label="Real answer" value={reveal.actual} unit={reveal.unit} icon={<Flag size={16} />} />
      </div>

      <button type="button" onClick={onNext} className="btn btn-primary h-14 text-xl md:col-start-1 md:row-start-3" autoFocus>
        {last ? "See today's results" : "Next pasture"}
      </button>
    </div>
  );
}
