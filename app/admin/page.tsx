import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Header, Screen } from "@/components/Chrome";
import { Meadow } from "@/components/Meadow";
import { GAME_TZ, SUGGESTION, addDays, formatNumber, gameDateOf, type GameDate } from "@/lib/game";
import { adminDay, type AdminQuestion } from "@/lib/server/admin";
import { ADMIN_COOKIE, isAdminSession } from "@/lib/server/adminAuth";
import { readPlayerId } from "@/lib/server/player";
import { getStore } from "@/lib/server/store";

export const metadata: Metadata = { title: "Flock admin", robots: { index: false, follow: false } };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SUGGESTIONS_SHOWN = 50;

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { timeZone: GAME_TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-US", { timeZone: GAME_TZ, hour: "numeric", minute: "2-digit" });

const ago = (iso: string, now: Date) => {
  const s = Math.round((now.getTime() - new Date(iso).getTime()) / 1000);
  if (s < 90) return `${s}s ago`;
  if (s < 90 * 60) return `${Math.round(s / 60)}m ago`;
  return `${Math.round(s / 3600)}h ago`;
};

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col">
      <span className="text-xs font-semibold text-muted">{label}</span>
      <span className="font-display text-lg font-bold tabular-nums leading-tight">{children}</span>
    </div>
  );
}

function QuestionCard({ q, now }: { q: AdminQuestion; now: Date }) {
  const cacheMatches = q.cache !== null && q.median !== null && Math.abs(q.cache.median - q.median) < 1e-9 * q.median;
  return (
    <section className="sticker flex flex-col gap-3 p-4 md:p-5">
      <h2 className="font-display text-lg font-semibold leading-snug">
        <span className="text-label">Q{q.position}.</span> {q.prompt}
        {q.voided && <span className="ml-2 text-sm text-flag">(voided)</span>}
      </h2>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {q.estimateMissing ? (
          <Fact label="Crowd estimate">
            <span className="text-flag">missing</span>
          </Fact>
        ) : (
          q.estimate !== null && <Fact label="Crowd estimate">{formatNumber(q.estimate)}</Fact>
        )}
        <Fact label="Guesses">{formatNumber(q.guessCount)}</Fact>
        <Fact label="Flock median">{q.median === null ? "—" : formatNumber(q.median)}</Fact>
        <Fact label="Last guess">{q.lastGuessAt ? time(q.lastGuessAt) : "—"}</Fact>
        {q.actual !== null ? <Fact label="Real answer">{formatNumber(q.actual)}</Fact> : <Fact label="Your guess">—</Fact>}
      </div>

      {q.histogram && q.median !== null ? (
        <Meadow
          histogram={q.histogram}
          median={q.median}
          guess={q.myGuess ?? undefined}
          actual={q.actual ?? undefined}
          unit={q.unit}
          perfect={false}
        />
      ) : (
        <p className="py-6 text-center text-muted">No guesses yet.</p>
      )}

      <p className="text-sm text-muted">
        {q.cache === null
          ? "Players haven't been served stats for this one yet."
          : `Players are being served: median ${formatNumber(q.cache.median)} from ${q.cache.guess_count} guesses, saved ${ago(q.cache.updated_at, now)}${q.cache.final ? " (final)" : ""}.`}{" "}
        {q.cache !== null &&
          (cacheMatches && q.cache.guess_count === q.guessCount
            ? "✅ Up to date."
            : q.cacheStale
              ? "⚠️ Behind the live guesses."
              : "Catches up on the next reveal.")}
      </p>
    </section>
  );
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// Live data on every request, so it streams in behind a fallback (required with cacheComponents).
export default function AdminPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={
        <Screen>
          <Header autoOpenHelp={false} account={false} />
          <p className="py-24 text-center font-display font-semibold text-muted">Counting sheep…</p>
        </Screen>
      }
    >
      <AdminDayView searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminDayView({ searchParams }: { searchParams: SearchParams }) {
  // The proxy already sent signed-out visitors to sign in; check again so this page is never served without it.
  if (!isAdminSession((await cookies()).get(ADMIN_COOKIE)?.value)) notFound();

  const params = await searchParams;
  const now = new Date();
  const today = gameDateOf(now);
  const asked = typeof params.date === "string" && DATE.test(params.date) ? (params.date as GameDate) : today;
  // No peeking at future days.
  const date = asked > today ? today : asked;
  const spoilers = params.answers === "1";

  const store = getStore();
  const [day, suggestions] = await Promise.all([
    adminDay(store, date, await readPlayerId(), spoilers),
    store.recentSuggestions(SUGGESTIONS_SHOWN),
  ]);
  const link = (d: GameDate, answers = spoilers) => `/admin?date=${d}${answers ? "&answers=1" : ""}`;

  return (
    <Screen>
      <Header autoOpenHelp={false} account={false} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-display text-sm font-semibold text-label">Admin · read-only</p>
          <h1 className="font-display text-2xl font-bold">{date === today ? `Today, ${date}` : date}</h1>
        </div>
        <nav className="flex flex-wrap gap-2 text-sm">
          <Link className="btn bg-card px-3" href={link(addDays(date, -1))}>
            ‹ Prev day
          </Link>
          {date < today && (
            <Link className="btn bg-card px-3" href={link(addDays(date, 1))}>
              Next day ›
            </Link>
          )}
          <Link className="btn bg-card px-3" href={link(date)} prefetch={false}>
            ↻ Refresh
          </Link>
          <Link className="btn bg-card px-3" href={link(date, !spoilers)}>
            {spoilers ? "Hide answers" : "Show all answers"}
          </Link>
          <form method="post" action="/api/admin/sign-out">
            <button type="submit" className="btn bg-card px-3">
              Sign out
            </button>
          </form>
        </nav>
      </div>

      <div className="sticker grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
        <Fact label="Players">{day.players}</Fact>
        <Fact label="Finished">{day.finished}</Fact>
        <Fact label="Best total">{day.finishedTotals[0] ?? "—"}</Fact>
        <Fact label="Checked at">{time(now.toISOString())}</Fact>
      </div>

      {day.questions.length === 0 ? (
        <p className="text-muted">No questions on this day.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {day.questions.map((q) => (
            <QuestionCard key={q.id} q={q} now={now} />
          ))}
        </div>
      )}

      <section className="sticker flex flex-col gap-2 p-4 md:p-5">
        <h2 className="font-display text-lg font-semibold">Suggested questions</h2>
        {suggestions.length === 0 ? (
          <p className="text-muted">None yet.</p>
        ) : (
          <ol className="divide-y-2 divide-ink/10">
            {suggestions.map((s) => (
              <li key={s.id} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:gap-3">
                <span className="shrink-0 text-sm tabular-nums text-muted sm:w-32">{when(s.created_at)}</span>
                <span className="break-words">{s.text}</span>
              </li>
            ))}
          </ol>
        )}
        <p className="text-xs text-muted">The newest {SUGGESTIONS_SHOWN}, all days. Players send at most {SUGGESTION.perPlayer.max} an hour.</p>
      </section>

      <p className="text-sm text-muted">
        Viewing this page never adds guesses or changes scores. The real answer only shows on questions you&rsquo;ve
        answered yourself, unless you choose &ldquo;Show all answers&rdquo;.
      </p>
    </Screen>
  );
}
