"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import type { ApiError, Friend, FriendsResponse } from "@/lib/api-types";
import { FRIENDS } from "@/lib/game";
import { GoogleSignIn, SignInNotice, post } from "./AccountCard";
import { Header, Screen } from "./Chrome";
import { FRIEND_COLOR } from "./Meadow";
import { Sheep } from "./Sheep";
import { useShare } from "./useShare";

type View = { kind: "loading" } | { kind: "error" } | { kind: "ready"; data: FriendsResponse };

/** POST to a friends route; the new friends page, or the error to show. */
const send = async (path: string, body?: unknown): Promise<{ ok: true; data: FriendsResponse } | { ok: false; error: string }> => {
  try {
    const res = await post(path, body ?? {});
    const json = (await res.json().catch(() => null)) as FriendsResponse | ApiError | null;
    if (res.ok && json && "signedIn" in json) return { ok: true, data: json };
    return { ok: false, error: (json && "error" in json && json.error) || "Something went wrong. Try again." };
  } catch {
    return { ok: false, error: "Couldn't reach the flock. Check your connection." };
  }
};

/** The name friends see. Used on the friends page and when accepting an invite. */
export function NameField({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-display text-sm font-semibold text-label">
        Your name for friends
      </label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={FRIENDS.nameMaxLength}
        autoComplete="nickname"
        autoFocus={autoFocus}
        placeholder="e.g. Sam"
        className="focus-ring min-h-11 rounded-2xl border-[2.5px] border-ink bg-card px-3 text-base text-ink placeholder:text-muted"
      />
      <p className="text-xs text-muted">Only your friends see it. Never your email.</p>
    </div>
  );
}

function NameForm({ initial, onSaved, onCancel }: { initial: string; onSaved: (d: FriendsResponse) => void; onCancel?: () => void }) {
  const [name, setName] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await send("/api/friends/name", { name });
    setBusy(false);
    if (res.ok) onSaved(res.data);
    else setError(res.error);
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <NameField value={name} onChange={setName} autoFocus={!onCancel} />
      {error && (
        <p role="alert" className="text-sm font-semibold text-flag">
          {error}
        </p>
      )}
      <div className="flex gap-3">
        <button type="submit" className="btn btn-primary h-11 px-5 text-base" disabled={busy || name.trim() === ""}>
          {busy ? "Saving…" : "Save"}
        </button>
        {onCancel && (
          <button type="button" className="btn bg-card h-11 px-4 text-base" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

function InviteLink({ url, onReset }: { url: string; onReset: () => Promise<string | null> }) {
  const { state, shareSheet, share } = useShare();
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = async () => {
    setBusy(true);
    const problem = await onReset();
    setBusy(false);
    setConfirmReset(false);
    setError(problem);
  };

  return (
    <section className="sticker flex flex-col gap-3 px-5 py-4 md:px-6" aria-label="Your invite link">
      <h3 className="font-display text-xl font-bold">Your invite link</h3>
      <p className="text-muted">
        Anyone who opens it and signs in becomes your friend. There&apos;s no search, so only people you send it to can
        find you.
      </p>
      <input
        readOnly
        value={url}
        aria-label="Invite link"
        onFocus={(e) => e.target.select()}
        className="min-h-11 w-full rounded-2xl border-2 border-dashed border-ink/40 bg-sky px-3 font-mono text-sm text-ink"
      />
      <button type="button" className="btn btn-primary h-12 text-lg" onClick={() => share(`Graze with me on The Flock 🐑 ${url}`)}>
        {state === "copied" ? "Copied!" : state === "shared" ? "Shared!" : shareSheet ? "Share your link" : "Copy your link"}
      </button>
      <p className="text-center text-sm empty:hidden" role="status">
        {state === "failed" ? "Couldn't reach the clipboard. Select the link above to copy it." : null}
      </p>
      {!confirmReset ? (
        <button type="button" className="self-start text-sm text-muted underline underline-offset-4" onClick={() => setConfirmReset(true)}>
          Reset link
        </button>
      ) : (
        <div className="flex flex-col gap-2 text-sm">
          <p>Make a new link? The old one stops working. Friends you already have stay.</p>
          <div className="flex gap-3">
            <button type="button" className="btn bg-card h-10 px-4 text-base" disabled={busy} onClick={() => void reset()}>
              {busy ? "Resetting…" : "New link"}
            </button>
            <button type="button" className="btn bg-card h-10 px-4 text-base" disabled={busy} onClick={() => setConfirmReset(false)}>
              Keep this one
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm font-semibold text-flag">
          {error}
        </p>
      )}
    </section>
  );
}

function FriendRow({ friend, onRemove }: { friend: Friend; onRemove: (f: Friend) => Promise<string | null> }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const remove = async () => {
    setBusy(true);
    const problem = await onRemove(friend);
    // On success this row disappears; only failures land here.
    setBusy(false);
    setError(problem);
  };
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 py-2.5">
      <Sheep size={30} color={FRIEND_COLOR} />
      <span className="min-w-0 flex-1 truncate font-semibold">{friend.name}</span>
      {!confirm ? (
        <button type="button" className="text-sm text-muted underline underline-offset-4" onClick={() => setConfirm(true)}>
          Remove
        </button>
      ) : (
        <span className="flex gap-3 text-sm">
          <button type="button" className="font-semibold text-flag underline underline-offset-4" disabled={busy} onClick={() => void remove()}>
            Remove {friend.name}?
          </button>
          <button type="button" className="underline underline-offset-4" disabled={busy} onClick={() => setConfirm(false)}>
            Keep
          </button>
        </span>
      )}
      {error && (
        <p role="alert" className="w-full text-sm text-flag">
          {error}
        </p>
      )}
    </li>
  );
}

function Ready({ data, setData }: { data: FriendsResponse; setData: (d: FriendsResponse) => void }) {
  const [editingName, setEditingName] = useState(false);

  if (!data.signedIn) {
    return (
      <section className="sticker flex flex-col gap-3 px-5 py-4 md:px-6">
        <h3 className="font-display text-xl font-bold">Graze with friends</h3>
        <p className="text-muted">
          Sign in to add friends with an invite link. You&apos;ll see their guesses on the meadow once you&apos;ve
          answered too, and a leaderboard of today&apos;s totals once you&apos;ve finished.
        </p>
        <GoogleSignIn next="/friends" />
      </section>
    );
  }

  if (!data.name) {
    return (
      <section className="sticker flex flex-col gap-3 px-5 py-4 md:px-6">
        <h3 className="font-display text-xl font-bold">Pick a name</h3>
        <p className="text-muted">Your friends need to know which sheep is you.</p>
        <NameForm initial="" onSaved={setData} />
      </section>
    );
  }

  const act = async (path: string, body?: unknown) => {
    const res = await send(path, body);
    if (!res.ok) return res.error;
    setData(res.data);
    return null;
  };

  return (
    <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start md:gap-x-8">
      <div className="flex flex-col gap-4">
        {data.inviteUrl && <InviteLink url={data.inviteUrl} onReset={() => act("/api/friends/reset-link")} />}
        <section className="flex flex-col gap-2 rounded-2xl border-2 border-dashed border-ink/25 px-4 py-3" aria-label="Your name">
          {editingName ? (
            <NameForm
              initial={data.name}
              onSaved={(d) => {
                setData(d);
                setEditingName(false);
              }}
              onCancel={() => setEditingName(false)}
            />
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <p>
                <span className="text-muted">Friends see you as </span>
                <span className="font-semibold">{data.name}</span>
              </p>
              <button type="button" className="font-semibold underline underline-offset-4" onClick={() => setEditingName(true)}>
                Change
              </button>
            </div>
          )}
        </section>
      </div>

      <section className="sticker px-3 py-2 md:px-4" aria-label="Your friends">
        <div className="flex items-baseline justify-between px-1 pt-1">
          <h3 className="font-display text-xl font-bold">Your friends</h3>
          <span className="text-sm tabular-nums text-muted">
            {data.friends.length} of {data.max}
          </span>
        </div>
        {data.friends.length === 0 ? (
          <p className="px-1 py-3 text-muted">No friends in your flock yet. Send someone your link.</p>
        ) : (
          <ul className="divide-y-2 divide-ink/10">
            {data.friends.map((f) => (
              <FriendRow key={f.id} friend={f} onRemove={(friend) => act("/api/friends/remove", { id: friend.id })} />
            ))}
          </ul>
        )}
        <p className="px-1 pb-2 pt-1 text-xs text-muted">
          Friends see your name, your guess on a question once they&apos;ve answered it too, and your daily total once
          they&apos;ve finished the day. Removing a friend removes you from their list as well.
        </p>
      </section>
    </div>
  );
}

/** The friends page: invite link, your name and your friends. */
export function Friends() {
  const [view, setView] = useState<View>({ kind: "loading" });

  const load = useCallback(async () => {
    setView({ kind: "loading" });
    try {
      const res = await fetch("/api/friends", { cache: "no-store" });
      if (!res.ok) return setView({ kind: "error" });
      setView({ kind: "ready", data: (await res.json()) as FriendsResponse });
    } catch {
      setView({ kind: "error" });
    }
  }, []);

  useEffect(() => {
    // Initial load of the friends page from the API.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  return (
    <Screen>
      <Header autoOpenHelp={false} />
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-2xl font-bold md:text-3xl">Friends</h2>
        <Link href="/" className="btn bg-card h-10 px-4 text-base">
          Today&apos;s flock
        </Link>
      </div>
      <SignInNotice />

      {view.kind === "loading" && (
        <div className="flex flex-col items-center gap-3 py-24 text-muted" role="status">
          <Sheep size={72} className="animate-bob" color={FRIEND_COLOR} />
          <p className="font-display font-semibold">Gathering your flock…</p>
        </div>
      )}

      {view.kind === "error" && (
        <div className="sticker flex flex-col items-center gap-3 px-5 py-8 text-center">
          <Sheep size={64} flip />
          <p className="font-semibold">Couldn&apos;t reach the pasture. Check your connection.</p>
          <button type="button" className="btn bg-sky px-5" onClick={() => void load()}>
            Try again
          </button>
        </div>
      )}

      {view.kind === "ready" && <Ready data={view.data} setData={(data) => setView({ kind: "ready", data })} />}
    </Screen>
  );
}
