"use client";

import { useId, useState, type FormEvent } from "react";
import { SUGGESTION } from "@/lib/game";
import type { ApiError } from "@/lib/api-types";

type State = { kind: "idle" } | { kind: "sending" } | { kind: "sent" } | { kind: "error"; message: string };

/** One-line form for players to suggest a question. The server checks and limits it. */
export function SuggestQuestion({ className = "" }: { className?: string }) {
  const id = useId();
  const [text, setText] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (state.kind === "sending" || text.trim() === "") return;
    setState({ kind: "sending" });
    try {
      const res = await fetch("/api/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        cache: "no-store",
      });
      if (res.ok) {
        setText("");
        setState({ kind: "sent" });
        return;
      }
      const body = (await res.json().catch(() => null)) as ApiError | null;
      setState({ kind: "error", message: body?.error ?? "Couldn't send that. Try again in a bit." });
    } catch {
      setState({ kind: "error", message: "Couldn't reach the flock. Check your connection and try again." });
    }
  };

  return (
    <form onSubmit={submit} className={`flex w-full flex-col gap-2 text-left ${className}`}>
      <label htmlFor={id} className="font-display text-sm font-semibold text-label">
        Got a question for the flock?
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (state.kind !== "idle" && state.kind !== "sending") setState({ kind: "idle" });
          }}
          maxLength={SUGGESTION.maxLength}
          autoComplete="off"
          enterKeyHint="send"
          placeholder="How many…"
          aria-describedby={`${id}-status`}
          className="focus-ring min-h-11 min-w-0 flex-1 rounded-2xl border-[2.5px] border-ink bg-card px-3 text-base text-ink placeholder:text-muted"
        />
        <button type="submit" className="btn bg-card px-4" disabled={state.kind === "sending" || text.trim() === ""}>
          {state.kind === "sending" ? "Sending…" : "Send"}
        </button>
      </div>
      <p
        id={`${id}-status`}
        role="status"
        className={`min-h-5 text-sm ${state.kind === "error" ? "font-semibold text-flag" : "text-muted"}`}
      >
        {state.kind === "sent"
          ? "Thanks! 🐑 We read every one."
          : state.kind === "error"
            ? state.message
            : null}
      </p>
    </form>
  );
}
