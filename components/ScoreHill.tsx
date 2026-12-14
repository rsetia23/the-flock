import type { CSSProperties } from "react";
import type { ScoreHill as ScoreHillData } from "@/lib/api-types";
import { formatNumber, hillHeightAt } from "@/lib/game";
import { Sheep } from "./Sheep";

// The panel is drawn in a 400×140 box stretched to the card's width: y units are
// pixels, x units are a share of the width. Same hill colors as the question
// screen (hill-front), so dark mode and the winter snow apply here too.
const W = 400;
const H = 140;
const BASE = 124; // ground line
const TOP = 60; // the tallest column; leaves room for the sheep and its label
const X0 = 24; // where 0 and the max total sit, inset so the sheep fits at the ends
const X1 = W - X0;

const xOf = (share: number) => X0 + share * (X1 - X0);
const yOf = (height: number) => BASE - height * (BASE - TOP);

/** A smooth outline through the column tops (Catmull-Rom as cubic Béziers), closed below the panel. */
const hillPath = (heights: readonly number[]): string => {
  const pts: [number, number][] = [
    [-10, BASE],
    ...heights.map((h, i): [number, number] => [xOf((i + 0.5) / heights.length), yOf(h)]),
    [W + 10, BASE],
  ];
  const clampY = (y: number) => Math.min(BASE, Math.max(TOP - 6, y)); // no dips below the ground
  const f = (n: number) => n.toFixed(1);
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
    const c1: [number, number] = [p1[0] + (p2[0] - p0[0]) / 6, clampY(p1[1] + (p2[1] - p0[1]) / 6)];
    const c2: [number, number] = [p2[0] - (p3[0] - p1[0]) / 6, clampY(p2[1] - (p3[1] - p1[1]) / 6)];
    d += ` C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return `${d} L${W + 10} ${H + 10} L-10 ${H + 10} Z`;
};

const pctOf = (x: number) => `${(x / W) * 100}%`;

/**
 * Where the "You · 412" label sits over the sheep. Centered, except near the
 * ends, where a centered label would hang past the panel and get clipped: it
 * then lines up with the sheep's outer edge and grows inward.
 */
const LABEL_EDGE_SHARE = 0.15;
const labelPlacement = (share: number) =>
  share > 1 - LABEL_EDGE_SHARE ? "right-0" : share < LABEL_EDGE_SHARE ? "left-0" : "left-1/2 -translate-x-1/2";

/** "Where you landed": today's totals as a hill, with your sheep standing at your score. */
export function ScoreHill({
  hill,
  total,
  maxTotal,
  topPercent,
}: {
  hill: ScoreHillData;
  total: number;
  maxTotal: number;
  topPercent: number;
}) {
  const share = maxTotal > 0 ? Math.min(Math.max(total / maxTotal, 0), 1) : 0;
  const sheepX = xOf(share);
  const sheepY = yOf(hillHeightAt(hill.heights, total, maxTotal));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((s) => ({ share: s, value: Math.round(s * maxTotal) }));

  return (
    <figure className="mt-4">
      <figcaption className="sr-only">
        Today&apos;s scores from {hill.players} sheep. You scored {total} of {maxTotal}, in the top {topPercent}%.
      </figcaption>
      <div className="relative overflow-hidden rounded-[18px] border-[2.5px] border-ink bg-panel" style={{ height: H }} aria-hidden>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
          <path
            d={hillPath(hill.heights)}
            className="hill-front fill-grass stroke-ink"
            strokeWidth="2.5"
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
          />
        </svg>
        <div
          className="animate-pop absolute flex -translate-x-1/2 -translate-y-full"
          style={{ left: pctOf(sheepX), top: sheepY + 5, "--d": "150ms" } as CSSProperties}
        >
          <span
            className={`absolute bottom-full mb-0.5 whitespace-nowrap rounded-full border-2 border-ink bg-card px-2 py-px font-display text-xs font-semibold leading-tight shadow-sticker-sm ${labelPlacement(share)}`}
          >
            You · {formatNumber(total)}
          </span>
          <Sheep size={40} color="#FF8A3D" />
        </div>
      </div>
      <div className="relative mt-1 h-4 text-[11px] font-semibold tabular-nums text-muted" aria-hidden>
        {ticks.map((t) => (
          <span key={t.share} className="absolute -translate-x-1/2" style={{ left: pctOf(xOf(t.share)) }}>
            {formatNumber(t.value)}
          </span>
        ))}
      </div>
      <p className="mt-1 text-xs text-muted" aria-hidden>
        {hill.players} {hill.players === 1 ? "sheep has" : "sheep have"} finished today.
      </p>
    </figure>
  );
}
