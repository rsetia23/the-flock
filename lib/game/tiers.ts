export type TierId = "herd" | "bellwether" | "flock" | "straggler" | "lost";

export interface Tier {
  id: TierId;
  name: string;
  /** Tile / wool color. */
  color: string;
  emoji: string;
  /** Lowest score (inclusive) in this tier. */
  min: number;
}

export const TIERS: readonly Tier[] = [
  { id: "herd", name: "One with the Herd", color: "#23301F", emoji: "⬛", min: 100 },
  { id: "bellwether", name: "Bellwether", color: "#FF8A3D", emoji: "🟧", min: 85 },
  { id: "flock", name: "In the Flock", color: "#B9E2A0", emoji: "🟩", min: 60 },
  { id: "straggler", name: "Straggler", color: "#E9E2CF", emoji: "⬜", min: 30 },
  { id: "lost", name: "Lost Sheep", color: "#FFFDF7", emoji: "🔲", min: 0 },
];

export const tierOf = (score: number): Tier => {
  const tier = TIERS.find((t) => score >= t.min);
  return tier ?? TIERS[TIERS.length - 1];
};

export const tierById = (id: TierId): Tier => {
  const tier = TIERS.find((t) => t.id === id);
  if (!tier) throw new Error(`Unknown tier ${id}`);
  return tier;
};

/**
 * Overall daily tier from the average question score. Floored so that
 * "One with the Herd" overall means every question was a 100.
 */
export const overallTierOf = (scores: readonly number[]): Tier => {
  if (scores.length === 0) return tierOf(0);
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  return tierOf(Math.floor(avg));
};
