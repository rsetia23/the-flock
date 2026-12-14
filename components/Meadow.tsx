import type { CSSProperties, ReactNode } from "react";
import { axisTicks, formatCompact, formatNumber, logPosition, viewWindow, type Histogram } from "@/lib/game";
import { Flag } from "./Chrome";
import { Sheep } from "./Sheep";

interface Props {
  histogram: Histogram;
  median: number;
  /** Your guess. Omitted on the admin view when you haven't answered. */
  guess?: number;
  /** The real answer. Omitted on the admin view to avoid spoilers. */
  actual?: number;
  unit: string;
  perfect: boolean;
  className?: string;
}

const MAX_STACK = 6;
// Each stacked sheep rises by --step (set on the panel, larger on wide screens).
const DROP_MS = 1200; // whole flock lands within ~1.5s with the last drop's own length

// Everything (crowd, markers, ticks) maps onto the same inner band of the panel,
// so markers at the very ends still fit with their arrows.
const EDGE = 6;
const x = (pos: number) => EDGE + pos * (100 - 2 * EDGE);

/** Where a value sits, and whether it's beyond the drawn range. */
const place = (value: number, lo: number, hi: number) => {
  const raw = Math.log(value / lo) / Math.log(hi / lo);
  return {
    pct: x(logPosition(value, lo, hi)),
    off: raw < 0 ? ("left" as const) : raw > 1 ? ("right" as const) : null,
  };
};

const at = (pct: number, extra?: CSSProperties): CSSProperties => ({ left: `${pct}%`, ...extra });

function Marker({
  pct,
  top,
  label,
  line,
  children,
  delay,
}: {
  pct: number;
  top: number;
  label: string;
  /** Color of the dashed line down to the ground. Omit for faint ink. */
  line?: string;
  children: ReactNode;
  delay: number;
}) {
  return (
    <>
      {/* Dashed line drawn as a gradient: iOS Safari drops fractional dashed borders. */}
      <div
        className={`absolute bottom-[26px] -translate-x-1/2 ${line ? "w-[2.5px]" : "w-[2px] text-ink/50"}`}
        style={at(pct, {
          top: top + 24,
          color: line,
          background: "repeating-linear-gradient(to bottom, currentColor 0 6px, transparent 6px 11px)",
        })}
      />
      <div
        className="animate-pop absolute flex -translate-x-1/2 flex-col items-center"
        style={at(pct, { top, "--d": `${delay}ms` } as CSSProperties)}
      >
        {children}
        <span className="sr-only">{label}</span>
      </div>
    </>
  );
}

export function Meadow({ histogram, median, guess, actual, unit, perfect, className }: Props) {
  // The window adapts so your guess, the real answer and most of the crowd all fit.
  const { lo, hi, columns: counts } = viewWindow(histogram, [guess, actual, median].filter((v): v is number => v !== undefined));
  const buckets = counts.length;
  const ticks = axisTicks(lo, hi);
  const maxCount = Math.max(1, ...counts);
  const per = Math.max(1, Math.ceil(maxCount / MAX_STACK));
  const total = counts.reduce((a, b) => a + b, 0);

  // One small sheep per `per` guesses, stacked in each bucket's column.
  const flock = counts.flatMap((count, col) =>
    Array.from({ length: Math.ceil(count / per) }, (_, row) => ({ col, row })),
  );
  const order = [...flock].sort((a, b) => a.row - b.row || a.col - b.col);
  const delayOf = new Map(order.map((s, i) => [`${s.col}-${s.row}`, Math.round((i / Math.max(1, order.length)) * DROP_MS)]));

  const you = guess === undefined ? null : place(guess, lo, hi);
  const flockAt = place(median, lo, hi);
  const real = actual === undefined ? null : place(actual, lo, hi);

  return (
    <div className={className}>
    <figure
      className="relative h-[250px] overflow-hidden [--step:8px] md:h-[310px] md:[--step:12px] rounded-[22px] border-[2.5px] border-ink bg-panel"
      role="img"
      aria-label={`${formatNumber(total)} guesses on a log scale from ${formatNumber(lo)} to ${formatNumber(hi)} ${unit}. Flock median ${formatNumber(median)}${guess === undefined ? "" : `, your guess ${formatNumber(guess)}`}${actual === undefined ? "" : `, real answer ${formatNumber(actual)}`}.`}
    >
      {/* ground */}
      <div className="absolute inset-x-0 bottom-0 h-[54px] border-t-[2.5px] border-ink bg-meadow ground-top" />
      <div className="absolute inset-x-0 bottom-0 h-[26px] bg-grass ground-base" />

      {/* markers: real answer, the bellwether at the median, and you */}
      {real && <Marker pct={real.pct} top={8} label="Real answer" line="#D9452B" delay={DROP_MS + 300}>
        <div className="flex items-end gap-0.5">
          {real.off === "left" && <span className="font-display text-sm font-bold">‹</span>}
          <span className="translate-x-[6px]"><Flag size={18} /></span>
          {real.off === "right" && <span className="font-display text-sm font-bold">›</span>}
        </div>
      </Marker>}
      <Marker pct={flockAt.pct} top={42} label="Flock" delay={DROP_MS + 150}>
        <Sheep size={36} bell wiggle={perfect} />
      </Marker>
      {you && <Marker pct={you.pct} top={84} label="You" line="#FF8A3D" delay={DROP_MS + 450}>
        <div className="flex items-center gap-0.5">
          {you.off === "left" && <span className="font-display text-sm font-bold">‹</span>}
          <Sheep size={30} color="#FF8A3D" />
          {you.off === "right" && <span className="font-display text-sm font-bold">›</span>}
        </div>
      </Marker>}

      {/* the crowd */}
      {flock.map(({ col, row }) => (
        <div
          key={`${col}-${row}`}
          className="animate-drop absolute"
          style={{
            left: `${x((col + 0.5) / buckets)}%`,
            bottom: `calc(30px + ${row} * var(--step))`,
            transform: "translateX(-50%)",
            "--d": `${delayOf.get(`${col}-${row}`) ?? 0}ms`,
          } as CSSProperties}
        >
          <span className="block origin-bottom md:scale-[1.45]">
            <Sheep size={14} flip={col % 2 === 0} />
          </span>
        </div>
      ))}

      {/* axis: round values at their true positions */}
      {ticks.map((t) => {
        const pct = x(logPosition(t, lo, hi));
        return (
          <div
            key={t}
            className="absolute bottom-[4px] flex -translate-x-1/2 flex-col items-center font-display text-xs font-semibold text-ink"
            style={{ left: `${Math.min(94, Math.max(6, pct))}%` }}
          >
            <span className="mb-0.5 h-1.5 w-[2px] rounded-full bg-ink/60" aria-hidden />
            {formatCompact(t)}
          </div>
        );
      })}
    </figure>
    <p className="mt-1.5 text-center text-xs text-muted">
      Each small sheep is {per === 1 ? "one guess" : `${per} guesses`} · log scale
    </p>
    </div>
  );
}
