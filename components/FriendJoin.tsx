"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { ApiError, FriendInviteResponse } from "@/lib/api-types";
import { FRIENDS } from "@/lib/game";
import { GoogleSignIn, SignInNotice, post } from "./AccountCard";
import { Header, Screen } from "./Chrome";
import { NameField } from "./Friends";
import { FRIEND_COLOR } from "./Meadow";
import { Sheep } from "./Sheep";

type View =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "error"; message: string }
  | { kind: "ready"; invite: FriendInviteResponse };

function Card({ children, flip }: { children: React.ReactNode; flip?: boolean }) {
  return (
    <section className="sticker mx-auto flex w-full max-w-lg flex-col items-center gap-3 px-5 py-8 text-center">
      <div className="flex items-end gap-1" aria-hidden>
        <Sheep size={56} color="#FF8A3D" flip={flip} />
        <Sheep size={56} color={FRIEND_COLOR} flip />
      </div>
      {children}
    </section>
  );
}

function Accept({ code, invite, onDone }: { code: string; invite: FriendInviteResponse; onDone: (i: FriendInviteResponse) => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inviter = invite.inviter ?? "A friend";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await post(`/api/friends/join/${encodeURIComponent(code)}`, invite.needsName ? { name } : {});
      const body = (await res.json().catch(() => null)) as FriendInviteResponse | ApiError | null;
      if (res.ok && body && "status" in body) return onDone(body);
      setError((body && "error" in body && body.error) || "Couldn't add them. Try again.");
    } catch {
      setError("Couldn't reach the flock. Check your connection.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h2 className="font-display text-2xl font-bold">{inviter} invited you to graze together</h2>
      <p className="text-muted">
        You&apos;ll see each other&apos;s guesses once you&apos;ve both answered a question, and a leaderboard of the
        day&apos;s totals once you&apos;ve finished.
      </p>
      <form onSubmit={submit} className="flex w-full flex-col gap-3 text-left">
        {invite.needsName && <NameField value={name} onChange={setName} autoFocus />}
        {error && (
          <p role="alert" className="text-sm font-semibold text-flag">
            {error}
          </p>
        )}
        <button
          type="submit"
          className="btn btn-primary h-12 text-lg"
          disabled={busy || (invite.needsName && name.trim() === "")}
        >
          {busy ? "Adding…" : `Add ${inviter}`}
        </button>
      </form>
    </Card>
  );
}

function Outcome({ code, invite, onDone }: { code: string; invite: FriendInviteResponse; onDone: (i: FriendInviteResponse) => void }) {
  const inviter = invite.inviter ?? "your friend";
  switch (invite.status) {
    case "signed_out":
      return (
        <Card>
          <h2 className="font-display text-2xl font-bold">A friend invited you to The Flock</h2>
          <p className="text-muted">
            Sign in with Google to add them. Your email stays private: friends only see the name you pick.
          </p>
          <GoogleSignIn next={`/friends/join/${code}`} label="Sign in to add them" />
          <Link href="/" className="font-display font-semibold underline underline-offset-4">
            Just play today&apos;s flock
          </Link>
        </Card>
      );
    case "can_join":
      return <Accept code={code} invite={invite} onDone={onDone} />;
    case "friends":
      return (
        <Card>
          <h2 className="font-display text-2xl font-bold">You and {inviter} are friends</h2>
          <p className="text-muted">Answer today&apos;s questions to see where {inviter} landed.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/" className="btn btn-primary h-12 px-6 text-lg">
              Play today
            </Link>
            <Link href="/friends" className="btn bg-card h-12 px-5 text-lg">
              Your friends
            </Link>
          </div>
        </Card>
      );
    case "self":
      return (
        <Card flip>
          <h2 className="font-display text-2xl font-bold">This is your own invite link</h2>
          <p className="text-muted">Send it to a friend: whoever opens it and signs in joins your flock.</p>
          <Link href="/friends" className="btn bg-card h-12 px-5 text-lg">
            Your friends
          </Link>
        </Card>
      );
    case "full":
    case "their_full":
      return (
        <Card>
          <h2 className="font-display text-2xl font-bold">This flock is full</h2>
          <p className="text-muted">
            {invite.status === "full"
              ? `You already have ${FRIENDS.max} friends. Remove one to add ${inviter}.`
              : `${inviter} already has ${FRIENDS.max} friends.`}
          </p>
          <Link href="/friends" className="btn bg-card h-12 px-5 text-lg">
            Your friends
          </Link>
        </Card>
      );
  }
}

/** Where an invite link lands: sign in, pick a name if needed, and add the friend. */
export function FriendJoin() {
  const { code } = useParams<{ code: string }>();
  const [view, setView] = useState<View>({ kind: "loading" });

  const load = useCallback(async () => {
    setView({ kind: "loading" });
    try {
      const res = await fetch(`/api/friends/join/${encodeURIComponent(code)}`, { cache: "no-store" });
      if (res.status === 404) return setView({ kind: "missing" });
      const body = (await res.json().catch(() => null)) as FriendInviteResponse | ApiError | null;
      if (res.ok && body && "status" in body) return setView({ kind: "ready", invite: body });
      setView({ kind: "error", message: (body && "error" in body && body.error) || "Something went wrong." });
    } catch {
      setView({ kind: "error", message: "Couldn't reach the pasture. Check your connection." });
    }
  }, [code]);

  useEffect(() => {
    // Look up the invite once the page is in the browser (it depends on this browser's sign-in).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  return (
    <Screen>
      <Header autoOpenHelp={false} />
      <SignInNotice />
      {view.kind === "loading" && <FriendJoinLoading />}
      {view.kind === "missing" && (
        <Card flip>
          <h2 className="font-display text-2xl font-bold">This invite link doesn&apos;t work</h2>
          <p className="text-muted">It may have been reset. Ask your friend for a new one.</p>
          <Link href="/" className="btn btn-primary h-12 px-6 text-lg">
            Play today&apos;s flock
          </Link>
        </Card>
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
      {view.kind === "ready" && (
        <Outcome code={code} invite={view.invite} onDone={(invite) => setView({ kind: "ready", invite })} />
      )}
    </Screen>
  );
}

export function FriendJoinLoading() {
  return (
    <div className="flex flex-col items-center gap-3 py-24 text-muted" role="status">
      <Sheep size={72} className="animate-bob" color={FRIEND_COLOR} />
      <p className="font-display font-semibold">Opening the gate…</p>
    </div>
  );
}
