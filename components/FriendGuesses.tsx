import type { FriendGuess } from "@/lib/api-types";
import { formatNumber } from "@/lib/game";
import { FRIEND_COLOR } from "./Meadow";
import { Sheep } from "./Sheep";

/** Friends' guesses on a question you've answered, closest to the flock first. */
export function FriendGuesses({ friends, unit, className = "" }: { friends: readonly FriendGuess[]; unit: string; className?: string }) {
  if (friends.length === 0) return null;
  const sorted = [...friends].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return (
    <section className={`rounded-2xl border-2 border-dashed border-ink/25 px-4 py-2.5 ${className}`} aria-label="Your friends' guesses">
      <h3 className="font-display text-sm font-semibold text-label">Your friends</h3>
      <ul className="mt-1 flex flex-col">
        {sorted.map((f, i) => (
          <li key={`${f.name}-${i}`} className="flex items-center gap-2.5 py-1">
            <Sheep size={22} color={FRIEND_COLOR} />
            <span className="min-w-0 flex-1 truncate font-semibold">{f.name}</span>
            <span className="text-sm tabular-nums text-muted">
              {formatNumber(f.guess)} {unit}
            </span>
            <span className="w-9 text-right font-display font-bold tabular-nums">{f.score}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
