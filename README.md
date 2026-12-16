# The Flock 🐑

[![CI](https://github.com/rsetia23/the-flock/actions/workflows/ci.yml/badge.svg)](https://github.com/rsetia23/the-flock/actions/workflows/ci.yml)

**Play it: [playtheflock.com](https://playtheflock.com)**

A daily crowd-guessing game. Five estimation questions a day, like "How many bones are
in a giraffe's neck?" The twist: don't guess the real answer. Guess what **everyone
else** guesses. You score 0 to 100 per question on how close you land to the flock's
median (log scale; 4x off or more = 0).

<p align="center">
  <img src="docs/question.png" width="250" alt="A question: how many keys are on a full-size US keyboard, with a sheep saying Baa... 110?">
  <img src="docs/reveal.png" width="250" alt="The reveal: a score of 82/100 and a meadow of sheep showing where everyone guessed">
  <img src="docs/results.png" width="250" alt="Daily results: 315/500, top 49% today, and your sheep standing on a hill of everyone's scores">
</p>

**Stack:** Next.js 16 (App Router, Cache Components) · React 19 · TypeScript (strict) ·
Tailwind v4 · Supabase Postgres · Vercel (Functions, Cron) · Vitest · Playwright · GitHub Actions

## Highlights

- **The server is the only source of truth.** Scoring, validation and medians all run
  server-side ([`lib/server/game.ts`](lib/server/game.ts)). A question you haven't
  answered yet returns the same 404 as one that doesn't exist, so the API never leaks
  upcoming questions or answers.
- **Troll-resistant scoring.** The crowd's answer is the median of the log of all
  guesses, after dropping interquartile-range outliers, so a handful of "999999999"
  guesses can't drag it ([`lib/game/scoring.ts`](lib/game/scoring.ts)).
- **Even the first sheep gets a score.** The admin's guess at the crowd (`crowd_estimate`)
  counts as 3 pretend guesses and fades out by 15 real ones, so early players get a fair
  provisional score instead of a free 100 or a blank.
- **Live but cheap.** Each question's median, histogram and score distribution are
  cached and recomputed at most every 30 seconds. A nightly cron job locks in final
  scores at midnight New York time, and it's safe to run twice across DST changes.
- **No accounts.** Players get an anonymous ID in a signed (HMAC), httpOnly cookie.
  Streaks carried over when the game moved domains, through an encrypted handoff.
- **Abuse limits.** Per-player and per-IP rate limits on guesses, strict input
  validation, security headers, and row-level security with no public policies:
  only the server can read the database.
- **Tested at two levels.** 130+ unit and service tests cover the pure game logic and
  the server rules (`npm test`, under a second). Playwright plays a full day in a real
  browser at desktop and phone sizes, against made-up demo questions (`npm run e2e`).
  Both run in CI on every pull request.

## Run it locally

```sh
nvm use            # Node 24
npm install
npm run dev        # http://localhost:3000
```

With no Supabase env vars set, dev uses an **in-memory store**: the questions in
`supabase/demo-questions.json` repeat every day and each day gets a fake crowd of
120 sheep, so reveals and percentiles have something to show. Data resets when the
server restarts. Set `MEDIAN_STORE=memory` to force it even when Supabase is configured.
To try the history page with past days, visit `/api/dev/seed-history`: it plays every
day since launch (up to 30) as your browser, locks them in, and opens `/history`. It only
exists on the in-memory store.

Signing in works locally too, without Google: on the in-memory store, "Sign in with
Google" signs you in as `you@example.com`, and `/auth/google?next=/history&as=sam@example.com`
picks someone else, to try a second device in another browser.

The real question schedule is **not in this repo**, since it holds future answers.
To play your own schedule locally, set `FLOCK_SCHEDULE` in `.env.local` to the path
of a JSON file shaped like `supabase/demo-questions.json`. `npm run demo` always uses
the demo questions, which is what you want for screen recordings.

```sh
npm test           # unit + service tests
npm run typecheck
npx eslint .
npm run e2e        # Playwright: builds, starts in demo mode on :3100, plays a full day
                   # (first time: npx playwright install chromium)
```

## Set up Supabase

1. Create a project, then run the files in `supabase/migrations/` in order in the SQL
   editor (or `supabase db push`).
   For sign-in (`0003_accounts.sql`): create a Google Cloud OAuth client (web) whose
   authorized redirect URIs are `https://<your-domain>/auth/callback` (and
   `http://localhost:3000/auth/callback`), turn on the Google provider in Supabase
   under Authentication with that client's ID and secret, and set `GOOGLE_CLIENT_ID`
   and `GOOGLE_CLIENT_SECRET` for the app. The server then talks to Google itself
   (so Google's screen shows your domain) and hands Google's ID token to Supabase,
   which checks it against the client ID.
   Without the two `GOOGLE_` variables, sign-in falls back to Supabase's own Google
   redirect: then the OAuth client also needs the project's `/auth/v1/callback`, and
   Authentication → URL Configuration → Redirect URLs needs `https://<your-domain>/auth/callback**`.
2. Seed questions: write a schedule (an array of days, each an array of 5 questions
   shaped like `supabase/demo-questions.json`) somewhere **outside the repo**, then
   `node scripts/generate-seed.mjs <schedule.json> [YYYY-MM-DD]` writes the SQL next to
   it, starting at the launch date or the date you pass; run it in Supabase.
   Every question needs a `crowd_estimate`: your guess at what the crowd will say (not
   the real answer). Re-running the script on an already-seeded schedule fills these in.
3. Copy `.env.example` to `.env.local` and fill in `SUPABASE_URL`,
   `SUPABASE_SERVICE_ROLE_KEY`, `PLAYER_COOKIE_SECRET`, `CRON_SECRET`, and for sign-in
   `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

RLS is enabled with no policies: only the server (service role) can read anything.

## Deploy (Vercel)

Set the same env vars in the Vercel project, plus `NEXT_PUBLIC_SITE_URL`.
`vercel.json` schedules `/api/cron/finalize` at **04:05 and 05:05 UTC**. Vercel cron
runs in UTC, so this is 00:05 New York time in both EDT and EST. The handler is
idempotent: it locks every finished, unlocked day in the past two weeks, so the
"wrong" run of the two is a no-op.

## How it fits together

```
lib/game/          pure, tested game logic (scoring, robust median, tiers, histogram,
                   percentiles, New York game-day math, streaks, share text)
lib/server/game.ts all server-side game rules: today, guess, reveal, results, finalize
lib/server/store/  Store interface + Supabase and in-memory implementations
lib/server/player.ts  anonymous player id in a signed (HMAC) httpOnly cookie
app/api/*          thin route handlers
components/        Sheep, Meadow, and the Question / Reveal / Results screens
```

### API

| Route | |
|---|---|
| `GET /api/today` | puzzle number, date, questions (prompt, unit, min, max, guess count), which you've answered. Sets the player cookie. |
| `POST /api/guess` `{ questionId, value }` | validates (positive integer within range, today only), stores, returns the reveal. 409 on a second guess, 429 past 15/min per player or 300/min per IP. |
| `GET /api/reveal/:questionId` | the reveal again, only for a question you've answered (used to resume). |
| `GET /api/results` | your 5 scores, total, tiers, top %, streak, locked flag, share text. |
| `GET/POST /api/cron/finalize` | `Authorization: Bearer $CRON_SECRET`. Final medians, final scores, locks the day. |

### Scoring details

- **Live stats** (`median_cache`): robust median, a log-scale histogram (drawn as at most 24 columns) and a 0..100
  score distribution per question, recomputed at most every 30s. Below 20 guesses
  ("early sheep", `EARLY_SHEEP_THRESHOLD`) it's recomputed on every request, and no percentile is shown.
- **Provisional score**: scored against the live median at submit time.
- **"Closer than X% of sheep"**: share of the crowd whose distance to the current
  median is greater than yours.
- **"Top X% today"** (`day_cache`): your total vs. the totals of everyone who finished
  the day, shown once 20 have.
- **Voided questions** (`questions.voided = true`) still show, but are left out of the
  total and the max (e.g. `/400`) and appear as ➖ in the share text.
- **Finalize**: recompute each question's median from all guesses, write `final_score`,
  lock `daily_results`, freeze `median_cache` and `day_cache`.

### Known v1 limits

- The rate limit is per server instance (in memory). For a hard global cap, add a
  Vercel WAF rate-limit rule on `/api/guess`.
- Recomputing live stats reads every guess value for the question (paged). Fine at
  thousands of players a day; at much larger scale, move the aggregation into SQL.
