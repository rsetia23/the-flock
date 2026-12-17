import Link from "next/link";
import type { ReactNode } from "react";
import { Sheep } from "./Sheep";
import { HowToPlay } from "./HowToPlay";
import { ThemeToggle } from "./ThemeToggle";
import { AccountButton } from "./AccountButton";

export function Header({
  puzzle,
  autoOpenHelp = true,
  account = true,
}: {
  puzzle?: number;
  autoOpenHelp?: boolean;
  /** Show the account button (not on the admin pages). */
  account?: boolean;
}) {
  return (
    <header className="flex items-center justify-between gap-2">
      <h1 className="whitespace-nowrap font-display text-[23px] font-bold leading-none tracking-tight min-[360px]:text-[28px] md:text-[34px]">
        <Link href="/" className="flex items-center gap-1.5 min-[360px]:gap-2">
          <Sheep size={34} bell />
          The Flock
        </Link>
      </h1>
      <div className="flex items-center gap-1.5 min-[360px]:gap-2.5">
        {puzzle !== undefined && (
          // Phones have no room for it next to four buttons: there the progress line says the day instead.
          <span className="hidden whitespace-nowrap rounded-full border-[2.5px] border-ink bg-card px-2.5 py-1 font-display text-sm font-semibold shadow-sticker-sm min-[360px]:px-3 md:inline">
            Day {puzzle}
          </span>
        )}
        <HowToPlay autoOpen={autoOpenHelp} />
        <ThemeToggle />
        {account && <AccountButton />}
      </div>
    </header>
  );
}

export type BarState = "done" | "current" | "todo";

export function Progress({ bars, current, puzzle }: { bars: BarState[]; current: number; puzzle?: number }) {
  return (
    <div>
      <p className="mb-1.5 font-display text-sm font-semibold text-label">
        {puzzle !== undefined && <span className="md:hidden">Day {puzzle} · </span>}
        Pasture {current} of {bars.length}
      </p>
      <ol className="flex gap-1.5" aria-label={`Pasture ${current} of ${bars.length}`}>
        {bars.map((state, i) => (
          <li
            key={i}
            aria-label={`Pasture ${i + 1}: ${state === "done" ? "done" : state === "current" ? "current" : "not yet"}`}
            className={`h-3 flex-1 rounded-full md:h-3.5 border-2 border-ink ${
              state === "done" ? "bg-grass" : state === "current" ? "bg-accent" : "bg-card"
            }`}
          />
        ))}
      </ol>
    </div>
  );
}

export function Screen({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-[430px] flex-col gap-4 px-4 pb-10 pt-5 md:max-w-[960px] md:gap-6 md:px-8 md:pt-10">
      {children}
      <footer className="mt-4 flex justify-center gap-2 text-sm text-muted">
        <Link href="/privacy" className="underline underline-offset-4 hover:text-ink">
          Privacy
        </Link>
        <span aria-hidden>·</span>
        <Link href="/suggest" className="underline underline-offset-4 hover:text-ink">
          Suggest a question
        </Link>
      </footer>
    </main>
  );
}

/** Little red flag marking the real answer. */
export function Flag({ size = 22 }: { size?: number }) {
  return (
    <svg viewBox="0 0 22 30" width={size} height={(size * 30) / 22} aria-hidden overflow="visible" className="text-ink">
      <path d="M4 2 V29" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" />
      <path d="M5 3 H19 L15.5 8.5 L19 14 H5 Z" fill="#D9452B" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" />
    </svg>
  );
}
