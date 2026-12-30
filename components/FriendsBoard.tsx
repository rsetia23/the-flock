import Link from "next/link";
import type { FriendsBoard as Board } from "@/lib/api-types";
import { QUESTIONS_PER_DAY } from "@/lib/game";
import { FRIEND_COLOR } from "./Meadow";
import { Sheep } from "./Sheep";

/** Today's friends leaderboard on the results screen. Only shown once you've finished the day. */
export function FriendsBoard({ board, maxTotal, locked, className = "" }: { board: Board; maxTotal: number; locked: boolean; className?: string }) {
  if (board.friendCount === 0) {
    return (
      <section className={`sticker flex flex-col items-start gap-2 px-5 py-4 ${className}`} aria-label="Friends">
        <h3 className="font-display text-lg font-bold">Graze with friends</h3>
        <p className="text-sm text-muted">
          Send friends your invite link to see their guesses on the meadow and a leaderboard of today&apos;s totals.
        </p>
        <Link href="/friends" className="btn bg-card h-10 px-4 text-base">
          Invite friends
        </Link>
      </section>
    );
  }

  const waiting = board.friendCount - (board.rows.length - 1);
  return (
    <section className={`sticker px-3 py-2 md:px-4 ${className}`} aria-label="Friends today">
      <div className="flex items-baseline justify-between gap-2 px-1 pt-1">
        <h3 className="font-display text-lg font-bold">Friends today</h3>
        <span className="text-xs text-muted">{locked ? "Final" : "Live · final at midnight ET"}</span>
      </div>
      <ol className="mt-1 divide-y-2 divide-ink/10">
        {board.rows.map((r, i) => (
          <li
            key={`${r.name}-${i}`}
            className={`flex items-center gap-2.5 px-1 py-2 ${r.you ? "-mx-1 rounded-xl bg-accent/15 px-2" : ""}`}
          >
            <span className="w-6 text-center font-display font-bold tabular-nums text-muted">{r.rank ?? "–"}</span>
            <Sheep size={26} color={r.you ? "#FF8A3D" : FRIEND_COLOR} />
            <span className="min-w-0 flex-1 truncate font-semibold">{r.name}</span>
            {r.finished ? (
              <span className="font-display text-lg font-bold tabular-nums">
                {r.total}
                <span className="text-xs font-semibold text-muted">/{maxTotal}</span>
              </span>
            ) : (
              <span className="text-sm text-muted">Grazing · {r.answered} of {QUESTIONS_PER_DAY}</span>
            )}
          </li>
        ))}
      </ol>
      <div className="flex items-center justify-between gap-2 px-1 pb-1 pt-2 text-xs text-muted">
        <span>{waiting > 0 ? `${waiting} ${waiting === 1 ? "friend hasn't" : "friends haven't"} played yet` : ""}</span>
        <Link href="/friends" className="font-display font-semibold text-ink underline underline-offset-4">
          Friends
        </Link>
      </div>
    </section>
  );
}
