"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { AccountResponse } from "@/lib/api-types";

/** Fired after sign-out or delete so every useAccount on the page (the header too) reloads. */
const ACCOUNT_CHANGED = "flock:account-changed";

const SIGN_IN_RESULTS: Record<string, { text: string; good: boolean }> = {
  created: { text: "Your streak is saved. Sign in with Google on any device to pick it up there.", good: true },
  signed_in: { text: "Signed in. Welcome back to the flock.", good: true },
  merged: { text: "Signed in, and this device's days joined your history.", good: true },
  cancelled: { text: "Sign-in cancelled. Nothing changed.", good: false },
  failed: { text: "Couldn't sign you in. Nothing changed, so try again.", good: false },
  expired: { text: "That sign-in took too long. Try again.", good: false },
  slow: { text: "Too many sign-in attempts. Try again in a few minutes.", good: false },
};

/** This browser's account status, or null while loading (or if it couldn't be read). */
export function useAccount(): [AccountResponse | null, () => Promise<void>] {
  const [account, setAccount] = useState<AccountResponse | null>(null);
  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/account", { cache: "no-store" });
      setAccount(res.ok ? ((await res.json()) as AccountResponse) : null);
    } catch {
      setAccount(null);
    }
  }, []);
  useEffect(() => {
    // Read the account status once the page is in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    const onChange = () => void load();
    window.addEventListener(ACCOUNT_CHANGED, onChange);
    return () => window.removeEventListener(ACCOUNT_CHANGED, onChange);
  }, [load]);
  return [account, load];
}

/** "?signin=merged" from /auth/callback, read once and then removed from the address bar. */
function useSignInResult(): [string | null, () => void] {
  const [result, setResult] = useState<string | null>(null);
  useEffect(() => {
    const url = new URL(window.location.href);
    const value = url.searchParams.get("signin");
    if (!value) return;
    url.searchParams.delete("signin");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    // A one-time message from the redirect, read after the page has loaded.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setResult(value);
  }, []);
  return [result, () => setResult(null)];
}

/** What happened on the way back from Google, for pages other than the history page. */
export function SignInNotice() {
  const [result] = useSignInResult();
  const message = result ? SIGN_IN_RESULTS[result] : undefined;
  if (!message) return null;
  return (
    <p
      role="status"
      className={`rounded-2xl border-[2.5px] border-ink px-4 py-3 font-semibold ${message.good ? "bg-grass-light text-[#23301F]" : "bg-card"}`}
    >
      {message.text}
    </p>
  );
}

export const post = (path: string, body?: unknown) =>
  fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width={20} height={20} aria-hidden>
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.9z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
    </svg>
  );
}

/** The "Sign in with Google" button. A plain link: /auth/google is a redirect, not a page. */
export function GoogleSignIn({ next = "/history", label = "Sign in with Google" }: { next?: string; label?: string }) {
  return (
    <a
      href={`/auth/google?next=${encodeURIComponent(next)}`}
      className="btn inline-flex h-12 items-center justify-center gap-2.5 self-start bg-card px-5 text-base"
    >
      <GoogleMark />
      {label}
    </a>
  );
}

/**
 * Account box on the history page. Signed out: "Save your streak". Signed in:
 * who you are, sign out, and delete the account (two steps).
 */
export function AccountCard({ streak }: { streak: number | null }) {
  const [account, reload] = useAccount();
  const [result, clearResult] = useSignInResult();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const message = result ? SIGN_IN_RESULTS[result] : undefined;

  const signOut = async () => {
    setBusy(true);
    const res = await post("/api/account/sign-out").catch(() => null);
    // A brand-new player: reload so every page (including ones kept in the background) starts over.
    if (res?.ok) return window.location.reload();
    setBusy(false);
    setError("Couldn't sign out. Try again.");
  };

  const remove = async () => {
    clearResult();
    setBusy(true);
    const res = await post("/api/account/delete", { confirm: "delete" }).catch(() => null);
    setBusy(false);
    setConfirmDelete(false);
    if (!res?.ok) return setError("Couldn't delete your account. Try again.");
    setError(null);
    await reload();
    window.dispatchEvent(new Event(ACCOUNT_CHANGED));
  };

  // Arriving from the header button (/history#account): the box only exists once the
  // status has loaded, so the browser's own jump to #account has already missed it.
  const loaded = account !== null;
  useEffect(() => {
    if (loaded && window.location.hash === "#account") {
      document.getElementById("account")?.scrollIntoView({ block: "center" });
    }
  }, [loaded]);

  return (
    <>
      {message && (
        <p
          role="status"
          className={`rounded-2xl border-[2.5px] border-ink px-4 py-3 font-semibold ${message.good ? "bg-grass-light text-[#23301F]" : "bg-card"}`}
        >
          {message.text}
        </p>
      )}

      {account && !account.signedIn && (
        <section id="account" className="sticker flex scroll-mt-6 flex-col gap-3 px-5 py-4 md:px-6" aria-label="Save your streak">
          <h3 className="font-display text-xl font-bold">Save your streak</h3>
          <p className="text-muted">
            {streak
              ? `Your ${streak}-day streak and history live only in this browser.`
              : "Your days live only in this browser."}{" "}
            Sign in with Google to keep them on any device, even if your cookies get cleared. Playing stays the same,
            and nothing is shown to anyone else.
          </p>
          <GoogleSignIn />
        </section>
      )}

      {account?.signedIn && (
        <section
          id="account"
          className="flex scroll-mt-6 flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl border-2 border-dashed border-ink/25 px-4 py-3"
          aria-label="Your account"
        >
          <p className="min-w-0 text-sm">
            <span className="text-muted">Signed in{account.email ? " as " : " with Google"}</span>
            {account.email && <span className="font-semibold">{account.email}</span>}
          </p>
          {!confirmDelete ? (
            <div className="flex gap-3 text-sm">
              <Link href="/friends" className="font-semibold underline underline-offset-4">
                Friends
              </Link>
              <button type="button" disabled={busy} onClick={() => void signOut()} className="font-semibold underline underline-offset-4">
                Sign out
              </button>
              <button type="button" disabled={busy} onClick={() => setConfirmDelete(true)} className="text-muted underline underline-offset-4">
                Delete account
              </button>
            </div>
          ) : (
            <div className="flex w-full flex-col gap-2 text-sm">
              <p>
                Delete your account? Your email is removed. Your days stay on this device, but won&apos;t follow you to
                other devices anymore.
              </p>
              <div className="flex gap-3">
                <button type="button" disabled={busy} onClick={() => void remove()} className="btn bg-flag h-10 px-4 text-base text-[#FFFDF7]">
                  Delete account
                </button>
                <button type="button" disabled={busy} onClick={() => setConfirmDelete(false)} className="btn bg-card h-10 px-4 text-base">
                  Keep it
                </button>
              </div>
            </div>
          )}
          {error && (
            <p role="alert" className="w-full text-sm text-flag">
              {error}
            </p>
          )}
        </section>
      )}
    </>
  );
}
