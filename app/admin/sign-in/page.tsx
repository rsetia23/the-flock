import type { Metadata } from "next";
import { Suspense } from "react";
import { Header, Screen } from "@/components/Chrome";
import { ADMIN_USER, adminReturnPath } from "@/lib/server/adminAuth";

export const metadata: Metadata = { title: "Flock admin · Sign in", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const MESSAGES: Record<string, string> = {
  wrong: "That's not the password.",
  slow: "Too many tries. Wait 15 minutes and try again.",
};

export default function SignInPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Screen>
      <Header autoOpenHelp={false} account={false} />
      <Suspense fallback={null}>
        <SignInForm searchParams={searchParams} />
      </Suspense>
    </Screen>
  );
}

async function SignInForm({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const error = typeof params.error === "string" ? MESSAGES[params.error] : undefined;
  const next = adminReturnPath(params.next);

  // A plain form post (no JavaScript needed), so password managers save and fill it.
  return (
    <form method="post" action="/api/admin/sign-in" className="mx-auto flex w-full max-w-sm flex-col gap-4 pt-6">
      <div>
        <p className="font-display text-sm font-semibold text-label">Admin</p>
        <h2 className="font-display text-2xl font-bold">Sign in</h2>
      </div>
      <input type="hidden" name="next" value={next} />
      {/* Fixed username so password managers save the pair; the password is all that's checked. */}
      <input type="text" name="username" autoComplete="username" value={ADMIN_USER} readOnly hidden />
      <div className="sticker px-4 pb-4 pt-3">
        <label htmlFor="password" className="font-display text-sm font-semibold text-label">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          autoFocus
          className="focus-ring mt-1 w-full rounded-md border-b-[2.5px] border-ink bg-transparent pb-1 font-display text-xl outline-none"
          aria-describedby="password-error"
        />
        <p id="password-error" className="mt-2 min-h-5 text-sm font-semibold text-flag" role="alert">
          {error}
        </p>
      </div>
      <button type="submit" className="btn btn-primary h-12 text-lg">
        Sign in
      </button>
      <p className="text-center text-sm text-muted">You&rsquo;ll stay signed in on this device for 30 days.</p>
    </form>
  );
}
