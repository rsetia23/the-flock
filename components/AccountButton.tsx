"use client";

import Link from "next/link";
import { useAccount } from "./AccountCard";

function Person() {
  return (
    <svg viewBox="0 0 24 24" width={22} height={22} aria-hidden fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
      <circle cx={12} cy={8.5} r={4} className="fill-bell" />
      <path d="M4.5 20.5c1.2-3.8 4-5.5 7.5-5.5s6.3 1.7 7.5 5.5" />
    </svg>
  );
}

/**
 * Header button to the account section on the history page. Signed in, it shows
 * the first letter of your email; signed out (or still loading), a person.
 */
export function AccountButton() {
  const [account] = useAccount();
  const signedIn = account?.signedIn === true;
  const initial = signedIn ? account.email?.trim().charAt(0).toUpperCase() : undefined;
  const label = signedIn ? "Your account" : "Sign in to save your streak";

  return (
    <Link
      href="/history#account"
      aria-label={label}
      title={label}
      className={`btn h-10 min-h-10 w-10 rounded-full p-0 text-ink min-[360px]:h-11 min-[360px]:w-11 ${signedIn ? "bg-grass-light text-[#23301F]" : "bg-card"}`}
    >
      {initial ? <span className="font-display text-lg font-bold leading-none">{initial}</span> : <Person />}
    </Link>
  );
}
