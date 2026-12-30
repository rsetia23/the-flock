"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { ApiError, LateDayResponse, RevealResponse } from "@/lib/api-types";
import { formatGameDate } from "@/lib/game";
import { GoogleSignIn } from "./AccountCard";
import { Header, Progress, Screen, type BarState } from "./Chrome";
import { QuestionScreen } from "./QuestionScreen";
import { RevealScreen } from "./RevealScreen";
import { Sheep } from "./Sheep";

type View =
  | { kind: "loading" }
  | { kind: "signed_out" }
  | { kind: "missing" }
  | { kind: "error"; message: string }
  | { kind: "question"; index: number }
  | { kind: "reveal"; index: number; reveal: RevealResponse };

type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: ApiError };

async function api<T>(path: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, { cache: "no-store", ...init });
    const body: unknown = await res.json().catch(() => ({ error: "Unexpected response." }));
    return res.ok ? { ok: true, data: body as T } : { ok: false, status: res.status, error: body as ApiError };
  } catch {
    return { ok: false, status: 0, error: { error: "Couldn't reach the pasture. Check your connection." } };
  }
}

const firstUnanswered = (day: LateDayResponse, after = -1) => day.questions.findIndex((q, i) => i > after && !q.answered);

function Notice({ children }: { children: React.ReactNode }) {
  return <div className="sticker flex flex-col items-center gap-3 px-5 py-8 text-center">{children}</div>;
}

/**
 * Play a closed day you missed (#20): the same question and reveal screens,
 * scored against the day's final flock. Late plays never count toward the
 * streak or the ranks. Reads the date from the URL, so it renders inside Suspense.
 */
export function LatePlay() {
  const { date } = useParams<{ date: string }>();
  const router = useRouter();
  const [day, setDay] = useState<LateDayResponse | null>(null);
  const [view, setView] = useState<View>({ kind: "loading" });
  const [submitting, setSubmitting] = useState(false);
  const [guessError, setGuessError] = useState<string | null>(null);
  const pastDay = `/history/${encodeURIComponent(date)}`;

  const load = useCallback(async () => {
    setView({ kind: "loading" });
    const res = await api<LateDayResponse>(`/api/late/${encodeURIComponent(date)}`);
    if (!res.ok) {
      if (res.status === 401) return setView({ kind: "signed_out" });
      if (res.status === 404) return setView({ kind: "missing" });
      return setView({ kind: "error", message: res.error.error });
    }
    setDay(res.data);
    const next = firstUnanswered(res.data);
    // Nothing left to play: the day is in the history already.
    if (next === -1) return router.replace(pastDay);
    setView({ kind: "question", index: next });
  }, [date, pastDay, router]);

  useEffect(() => {
    // Load the day from the API whenever the date in the URL changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const markAnswered = (index: number) =>
    setDay((d) => (d ? { ...d, questions: d.questions.map((q, i) => (i === index ? { ...q, answered: true } : q)) } : d));

  const submit = async (index: number, value: number) => {
    if (!day) return;
    setSubmitting(true);
    setGuessError(null);
    const res = await api<RevealResponse>("/api/late/guess", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId: day.questions[index].id, value }),
    });
    setSubmitting(false);
    if (res.ok) {
      markAnswered(index);
      return setView({ kind: "reveal", index, reveal: res.data });
    }
    // Answered in another tab, or signed out meanwhile: start over from the server's view.
    if (res.error.code === "duplicate" || res.status === 401 || res.status === 404) return load();
    setGuessError(res.error.error);
  };

  const next = (index: number) => {
    if (!day) return;
    setGuessError(null);
    const after = firstUnanswered(day, index);
    const wrapped = after === -1 ? firstUnanswered(day) : after;
    if (wrapped === -1) return router.push(pastDay);
    setView({ kind: "question", index: wrapped });
  };

  const playing = view.kind === "question" || view.kind === "reveal";
  const bars: BarState[] =
    day?.questions.map((q, i) => (q.answered ? "done" : playing && view.index === i ? "current" : "todo")) ?? [];

  return (
    <Screen>
      <Header autoOpenHelp={false} puzzle={day?.puzzle} />
      <Link href="/history" className="self-start font-display font-semibold underline underline-offset-4">
        ‹ Your past days
      </Link>

      {day && playing && (
        <p className="rounded-2xl border-[2.5px] border-dashed border-ink/40 px-4 py-2.5 text-sm">
          <span className="font-display font-semibold">☾ Playing Day {day.puzzle} late</span>
          <span className="text-muted"> · {formatGameDate(day.date)}. Scored against that day&apos;s final flock; it won&apos;t count toward your streak or rank.</span>
        </p>
      )}

      {playing && day && <Progress bars={bars} current={view.index + 1} puzzle={day.puzzle} />}

      {view.kind === "loading" && (
        <div className="flex flex-col items-center gap-3 py-24 text-muted" role="status">
          <Sheep size={72} className="animate-bob" />
          <p className="font-display font-semibold">Fetching that day&apos;s flock…</p>
        </div>
      )}

      {view.kind === "signed_out" && (
        <Notice>
          <Sheep size={64} />
          <p className="font-display text-xl font-semibold">Sign in to play past days.</p>
          <p className="text-muted">Catch up on days you missed. Late plays are scored but never change your streak.</p>
          <div className="flex justify-center">
            <GoogleSignIn next={`${pastDay}/play`} />
          </div>
        </Notice>
      )}

      {view.kind === "missing" && (
        <Notice>
          <Sheep size={64} flip />
          <p className="font-display text-xl font-semibold">That day can&apos;t be played.</p>
          <p className="text-muted">Only days that have closed, at midnight New York time, can be played late.</p>
          <Link href="/history" className="btn bg-card h-12 px-6 text-lg">
            Your past days
          </Link>
        </Notice>
      )}

      {view.kind === "error" && (
        <Notice>
          <Sheep size={64} flip />
          <p className="font-semibold">{view.message}</p>
          <button type="button" className="btn bg-sky px-5" onClick={() => void load()}>
            Try again
          </button>
        </Notice>
      )}

      {view.kind === "question" && day && (
        <QuestionScreen
          key={day.questions[view.index].id}
          question={day.questions[view.index]}
          submitting={submitting}
          error={guessError}
          onSubmit={(value) => void submit(view.index, value)}
          late
        />
      )}

      {view.kind === "reveal" && day && (
        <RevealScreen
          key={view.reveal.questionId}
          reveal={view.reveal}
          last={day.questions.every((q) => q.answered)}
          onNext={() => next(view.index)}
          doneLabel={`See Day ${day.puzzle}`}
        />
      )}
    </Screen>
  );
}

export function LatePlayLoading() {
  return (
    <div className="flex flex-col items-center gap-3 py-24 text-muted" role="status">
      <Sheep size={72} className="animate-bob" />
      <p className="font-display font-semibold">Fetching that day&apos;s flock…</p>
    </div>
  );
}
