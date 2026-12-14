import type { Tier } from "@/lib/game";

/** Pill in the tier's color. The dark "herd" tier gets cream text. */
export function TierBadge({ tier, prefix }: { tier: Tier; prefix?: string }) {
  const dark = tier.id === "herd";
  return (
    <span
      className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border-[2.5px] border-ink px-3 py-1 font-display text-sm font-semibold shadow-sticker-sm"
      style={{ background: tier.color, color: dark ? "#FFFDF7" : "#23301F" }}
    >
      {dark && <span aria-hidden>🔔</span>}
      {prefix}
      {tier.name}
    </span>
  );
}
