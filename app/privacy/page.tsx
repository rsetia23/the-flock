import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Header, Screen } from "@/components/Chrome";

export const metadata: Metadata = {
  title: "Privacy · The Flock",
  description: "What The Flock stores about you, and what it doesn't.",
};

const UPDATED = "December 30, 2026";
const CONTACT = "support@playtheflock.com";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-display text-xl font-bold">{title}</h3>
      {children}
    </section>
  );
}

const list = "flex list-disc flex-col gap-1.5 pl-5 marker:text-label";
const code = "rounded bg-sky px-1 py-0.5 font-mono text-[0.9em]";

/**
 * Keep this page true to the code. If you add a cookie, a local-storage key,
 * a third-party service or anything stored about players, update it here.
 */
export default function PrivacyPage() {
  return (
    <Screen>
      <Header autoOpenHelp={false} />
      <article className="sticker mx-auto flex w-full max-w-3xl flex-col gap-6 px-5 py-6 leading-relaxed md:px-8 md:py-8">
        <div>
          <h2 className="font-display text-3xl font-bold">Privacy</h2>
          <p className="mt-1 text-sm text-muted">Last updated {UPDATED}</p>
        </div>

        <Section title="The short version">
          <p>
            You can play The Flock without an account. Unless you choose to sign in with Google, we don&apos;t know your
            name or email, and there are no ads, analytics or trackers. Your browser gets a random id so the game can remember your guesses, scores and
            streak. That id isn&apos;t linked to who you are. If you sign in, you can also add friends: they see the name
            you pick and your guesses, and no one else does. We don&apos;t sell or rent anything we hold.
          </p>
        </Section>

        <Section title="What's stored on your device">
          <ul className={list}>
            <li>
              <strong>A cookie with your random player id</strong> (<code className={code}>median_pid</code>). It is
              signed so it can&apos;t be forged, can&apos;t be read by scripts on the page, and lasts 400 days from your
              last visit.
            </li>
            <li>
              <strong>A short-lived sign-in cookie</strong> (<code className={code}>flock_signin</code>), only while you
              sign in with Google. It holds a one-time code that proves the sign-in started here, and is deleted as soon
              as you&apos;re back, or after 10 minutes.
            </li>
            <li>
              <strong>A few settings in your browser&apos;s local storage:</strong> your light or dark theme, whether
              you&apos;ve seen the how-to-play guide, and whether you&apos;ve dismissed yesterday&apos;s recap or the
              notice about the game&apos;s move to a new address. These never leave your device.
            </li>
          </ul>
        </Section>

        <Section title="What's stored on our servers">
          <ul className={list}>
            <li>Your guesses, with the time you made them, and the scores and daily totals worked out from them.</li>
            <li>
              All of it is linked only to your random player id. If you sign in, that id is also linked to your account
              (below).
            </li>
            <li>
              It&apos;s kept for as long as the game runs: each day&apos;s guesses make up that day&apos;s flock, so
              they stay part of its final median and scores.
            </li>
            <li>
              If you suggest a question, its text and the time you sent it, linked to your random player id so we can
              limit how many one player sends. If you&apos;re signed in, that id belongs to your account. Only we read
              suggestions, and they&apos;re never shown with your id. They&apos;re kept for as long as the game runs,
              unless you ask us to remove one. Please don&apos;t put personal details in them.
            </li>
          </ul>
          <p>
            Other players only ever see the crowd as a whole: the flock&apos;s median, the spread of guesses and the
            spread of scores. Your id is never shown to anyone, and your individual guesses are shown only to friends
            you add yourself (below). A result you share only contains what&apos;s in the share text.
          </p>
        </Section>

        <Section title="Signing in with Google (optional)">
          <p>
            Signing in keeps your streak and history on any device. If you do, we store your Google account&apos;s
            email address and an account id, linked to your random player id, plus a name and your friends if you use
            friends (below). That&apos;s all: we don&apos;t get your Google password, contacts or anything else from
            your Google account.
          </p>
          <ul className={list}>
            <li>Your email is never shown to other players, and we never send marketing email.</li>
            <li>
              Signing in on another device brings that device&apos;s days into your history. Every day is kept, and for
              a day played on both, the better final result counts.
            </li>
            <li>Signing out gives this browser a new random id. Your days stay with your account.</li>
            <li>
              <strong>Deleting your account</strong> (on the history page) removes your email, the account, your name
              for friends and all your friendships. Your days stay on that device as an anonymous player&apos;s, the same as for anyone who never signed in.
            </li>
          </ul>
        </Section>

        <Section title="Friends (optional)">
          <p>
            If you&apos;re signed in, you can add friends by sending them your invite link. Anyone who opens it and
            signs in becomes your friend. There&apos;s no search by name or email, so no one can look you up or find out
            that you play.
          </p>
          <ul className={list}>
            <li>
              To use friends, you pick a name. We store it with your account, and only your friends see it. Your email
              is never shown to them.
            </li>
            <li>
              Your friends see your guess on a question once they&apos;ve answered it themselves, and your daily total
              once they&apos;ve finished that day. You see the same of theirs.
            </li>
            <li>
              We store who is friends with whom, and your invite link&apos;s random code. Resetting your link makes the
              old one stop working. Removing a friend removes the friendship for both of you, and deleting your account
              removes all your friendships and your name.
            </li>
          </ul>
        </Section>

        <Section title="IP addresses">
          <p>
            To stop scripted flooding, the game counts recent guesses per IP address for about a minute, and recent
            question suggestions per IP address for about an hour, and recent invite link visits per IP address for about
            ten minutes. Those counts are kept only in memory and are never
            saved. Our hosting provider keeps standard request logs, which include IP
            addresses, for a limited time.
          </p>
        </Section>

        <Section title="Services we use">
          <ul className={list}>
            <li>
              <strong>Vercel</strong> hosts the site.
            </li>
            <li>
              <strong>Google</strong> confirms who you are, only if you choose to sign in with Google.
            </li>
            <li>
              <strong>Supabase</strong> hosts the database and handles signing in with Google. Only our server can
              read the database: your browser never talks to it directly.
            </li>
          </ul>
          <p>Fonts are served from this site, so loading the game doesn&apos;t contact anyone else.</p>
        </Section>

        <Section title="Removing your data">
          <p>
            If you&apos;ve signed in, delete your account on the history page, or email us. That also takes you off
            your friends&apos; lists. Without an account, clearing
            this site&apos;s cookies removes the link between your browser and your past days. What stays on
            the server is then a set of guesses under a random id that no one can connect to you, including us: since
            we don&apos;t know who you are, we have no way to look up your days from an email.
          </p>
          <p>
            Question suggestions work the same way: deleting your account leaves them under an anonymous id. To have a
            suggestion removed, email us its wording and we&apos;ll delete it.
          </p>
        </Section>

        <Section title="Children">
          <p>
            The Flock isn&apos;t aimed at children under 13, and we don&apos;t knowingly collect personal information
            from them. Playing doesn&apos;t ask for any.
          </p>
        </Section>

        <Section title="Changes">
          <p>
            If what we store changes, this page will say so before it happens, with a new date at the top. A real change gets a note on the site, not a silent edit.
          </p>
        </Section>

        <Section title="Contact">
          <p>
            Questions about your data, or anything on this page: email{" "}
            <a href={`mailto:${CONTACT}`} className="font-semibold underline underline-offset-4">
              {CONTACT}
            </a>
            .
          </p>
        </Section>

        <Link href="/" className="btn btn-primary h-12 self-center px-6 text-lg">
          Back to the flock
        </Link>
      </article>
    </Screen>
  );
}
