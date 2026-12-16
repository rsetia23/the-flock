"use client";

import { useCallback, useEffect, useState } from "react";
import type { ApiError, ResultsResponse, RevealResponse, TodayResponse } from "@/lib/api-types";
import { Header, Progress, Screen, type BarState } from "./Chrome";
import { MoveNotice } from "./MoveNotice";
import { QuestionScreen } from "./QuestionScreen";
import { ResultsScreen } from "./ResultsScreen";
import { RevealScreen } from "./RevealScreen";
import { Sheep } from "./Sheep";
import { YesterdayRecap } from "./YesterdayRecap";

type View =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "empty" }
  | { kind: "question"; index: number }
  | { kind: "reveal"; index: number; reveal: RevealResponse }
  | { kind: "results"; results: ResultsResponse };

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

const firstUnanswered = (today: TodayResponse, after = -1) =>
  today.questions.findIndex((q, i) => i > after && !q.answered);

export function Game() {
  const [today, setToday] = useState<TodayResponse | null>(null);
  const [view, setView] = useState<View>({ kind: "loading" });
  const [submitting, setSubmitting] = useState(false);
  const [guessError, setGuessError] = useState<string | null>(null);

  const showResults = useCallback(async () => {
    setView({ kind: "loading" });
    const res = await api<ResultsResponse>("/api/results");
    setView(res.ok ? { kind: "results", results: res.data } : { kind: "error", message: res.error.error });
  }, []);

  const load = useCallback(async () => {
    setView({ kind: "loading" });
    const res = await api<TodayResponse>("/api/today");
    if (!res.ok) return setView({ kind: "error", message: res.error.error });
    setToday(res.data);
    if (res.data.questions.length === 0) return setView({ kind: "empty" });
    const next = firstUnanswered(res.data);
    if (next === -1) return showResults();
    setView({ kind: "question", index: next });
  }, [showResults]);

  useEffect(() => {
    // Initial load of today's puzzle from the API.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const markAnswered = (index: number) =>
    setToday((t) =>
      t ? { ...t, questions: t.questions.map((q, i) => (i === index ? { ...q, answered: true } : q)) } : t,
    );

  const submit = async (index: number, value: number) => {
    if (!today) return;
    const question = today.questions[index];
    setSubmitting(true);
    setGuessError(null);
    const res = await api<RevealResponse>("/api/guess", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId: question.id, value }),
    });
    setSubmitting(false);

    if (res.ok) {
      markAnswered(index);
      return setView({ kind: "reveal", index, reveal: res.data });
    }
    if (res.error.code === "duplicate") {
      // Answered in another tab: show that answer instead.
      const reveal = await api<RevealResponse>(`/api/reveal/${encodeURIComponent(question.id)}`);
      markAnswered(index);
      if (reveal.ok) return setView({ kind: "reveal", index, reveal: reveal.data });
      return load();
    }
    if (res.error.code === "closed" || res.error.code === "not_found") return load(); // the day rolled over
    setGuessError(res.error.error);
  };

  const next = (index: number) => {
    if (!today) return;
    setGuessError(null);
    const after = firstUnanswered(today, index);
    const wrapped = after === -1 ? firstUnanswered(today) : after;
    if (wrapped === -1) return void showResults();
    setView({ kind: "question", index: wrapped });
  };

  const bars: BarState[] =
    today?.questions.map((q, i) => {
      const current = (view.kind === "question" || view.kind === "reveal") && view.index === i;
      if (q.answered) return "done";
      return current ? "current" : "todo";
    }) ?? [];
  const currentNumber = view.kind === "question" || view.kind === "reveal" ? view.index + 1 : 0;

  return (
    <Screen>
      <Header puzzle={today?.puzzle} />

      {today?.move && <MoveNotice move={today.move} />}

      {today?.yesterday && view.kind !== "loading" && <YesterdayRecap recap={today.yesterday} />}

      {(view.kind === "question" || view.kind === "reveal") && <Progress bars={bars} current={currentNumber} puzzle={today?.puzzle} />}

      {view.kind === "loading" && (
        <div className="flex flex-col items-center gap-3 py-24 text-muted" role="status">
          <Sheep size={72} className="animate-bob" />
          <p className="font-display font-semibold">Rounding up the flock…</p>
        </div>
      )}

      {view.kind === "error" && (
        <div className="sticker flex flex-col items-center gap-3 px-5 py-8 text-center">
          <Sheep size={64} flip />
          <p className="font-semibold">{view.message}</p>
          <button type="button" className="btn bg-sky px-5" onClick={() => void load()}>
            Try again
          </button>
        </div>
      )}

      {view.kind === "empty" && (
        <div className="sticker flex flex-col items-center gap-3 px-5 py-8 text-center">
          <Sheep size={64} />
          <p className="font-display text-xl font-semibold">The pasture is resting today.</p>
          <p className="text-muted">No puzzle is scheduled. Check back tomorrow.</p>
        </div>
      )}

      {view.kind === "question" && today && (
        <QuestionScreen
          key={today.questions[view.index].id}
          question={today.questions[view.index]}
          submitting={submitting}
          error={guessError}
          onSubmit={(value) => void submit(view.index, value)}
        />
      )}

      {view.kind === "reveal" && today && (
        <RevealScreen
          key={view.reveal.questionId}
          reveal={view.reveal}
          last={today.questions.every((q) => q.answered)}
          onNext={() => next(view.index)}
        />
      )}

      {view.kind === "results" && <ResultsScreen results={view.results} />}
    </Screen>
  );
}
