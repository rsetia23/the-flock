import type { CSSProperties } from "react";

interface SheepProps {
  /** Wool color. Defaults to cream. */
  color?: string;
  /** Wear the bellwether's bell. */
  bell?: boolean;
  /** Wiggle the bell (e.g. on a perfect 100). */
  wiggle?: boolean;
  /** Width in px. Height follows the 64:50 aspect. */
  size?: number;
  /** Face left instead of right. */
  flip?: boolean;
  /** Accessible name. Without one the sheep is decorative. */
  title?: string;
  className?: string;
  style?: CSSProperties;
}

// Wool is a cloud of overlapping puffs. Drawn twice: a thick ink stroke pass,
// then a fill pass on top that hides the inner strokes, leaving one clean outline.
const PUFFS: readonly [number, number, number][] = [
  [12, 27, 8],
  [17, 18.5, 8.5],
  [28, 14, 9.5],
  [39, 15.5, 9],
  [46, 23, 7.5],
  [41, 33, 8],
  [28, 35.5, 8.5],
  [16, 34, 7.5],
];

/** Is a hex color dark enough that a dark head would vanish into it? */
const isDark = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const lum = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum < 90;
};

/**
 * Colors come from the `.sheep` classes in globals.css, not SVG attributes, so
 * extensions like Dark Reader recolor them via the stylesheet instead of
 * rewriting the server-rendered markup (which breaks hydration). A custom wool
 * color is passed as the --wool variable.
 */
export function Sheep({ color, bell = false, wiggle = false, size = 64, flip = false, title, className, style }: SheepProps) {
  const vars =
    color === undefined
      ? style
      : ({
          "--wool": color,
          ...(isDark(color) ? { "--head": "#4A5644", "--sheep-line": "var(--sheep-dark-line)" } : {}),
          ...style,
        } as CSSProperties);
  const wool = (cls: string) => (
    <g className={cls}>
      <ellipse cx={29} cy={25.5} rx={19} ry={11} />
      {PUFFS.map(([cx, cy, r]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />
      ))}
    </g>
  );

  return (
    <svg
      viewBox="0 0 64 50"
      width={size}
      height={(size * 50) / 64}
      className={className ? `sheep ${className}` : "sheep"}
      style={vars}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      overflow="visible"
    >
      <g transform={flip ? "translate(64 0) scale(-1 1)" : undefined}>
        <g className="s-leg">
          <rect x={15} y={36} width={5} height={12} rx={2.5} />
          <rect x={23} y={38} width={5} height={11} rx={2.5} />
          <rect x={35} y={38} width={5} height={11} rx={2.5} />
          <rect x={42} y={36} width={5} height={12} rx={2.5} />
        </g>
        {wool("s-wool-outline")}
        {wool("s-wool")}
        <ellipse className="s-ear" cx={46} cy={20} rx={4.5} ry={2.4} transform="rotate(-28 46 20)" />
        <ellipse className="s-head" cx={53} cy={26} rx={7.5} ry={9} />
        <circle className="s-tuft" cx={51} cy={17.5} r={3.6} />
        <circle className="s-eye" cx={55.5} cy={24} r={1.6} />
        {/* Santa hat: hidden by CSS outside the winter season. */}
        <g className="s-hat">
          <path className="s-hat-cap" d="M46.5 17.5 C46 10 43 6 37.5 7.5 C44 2.5 56 4 59.5 17 Z" />
          <circle className="s-hat-trim" cx={37} cy={8} r={2.8} />
          <rect className="s-hat-trim" x={45} y={14.6} width={16} height={4.6} rx={2.3} transform="rotate(-6 53 17)" />
        </g>
        {/* Party hat: hidden by CSS outside New Year's. */}
        <g className="s-party">
          <path className="s-party-cone" d="M45.5 18.5 L52 1.5 L60 16.5 Z" />
          <path className="s-party-stripe" d="M47.8 12.6 L57.2 11.3 M49.7 7.5 L54.8 6.8" />
          <circle className="s-party-pom" cx={52} cy={1.5} r={2.6} />
        </g>
        {bell && (
          <g className={wiggle ? "bell-wiggle" : undefined}>
            <path className="s-collar" d="M44 33.5 Q50 37 56 33" />
            <path className="s-bell" d="M46.5 36.2 Q46.5 35 47.7 35 H52.3 Q53.5 35 53.5 36.2 L55 42 H45 Z" />
            <circle className="s-clapper" cx={50} cy={43.3} r={1.4} />
          </g>
        )}
      </g>
    </svg>
  );
}
