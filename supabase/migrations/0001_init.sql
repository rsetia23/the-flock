-- Median: initial schema.
-- All access goes through the Next.js server with the service role key.
-- RLS is on with no policies, so the anon/authenticated keys can read nothing
-- (in particular, never actual_answer or future questions).

create extension if not exists pgcrypto;

create table public.questions (
  id            uuid primary key default gen_random_uuid(),
  game_date     date not null,
  position      smallint not null check (position between 1 and 5),
  prompt        text not null,
  unit          text not null,
  actual_answer bigint not null check (actual_answer > 0),
  min_valid     bigint not null check (min_valid >= 1),
  max_valid     bigint not null,
  voided        boolean not null default false,
  unique (game_date, position),
  check (max_valid >= min_valid)
);

create table public.guesses (
  id                uuid primary key default gen_random_uuid(),
  question_id       uuid not null references public.questions (id) on delete cascade,
  player_id         uuid not null,
  value             bigint not null check (value > 0),
  provisional_score smallint check (provisional_score between 0 and 100),
  final_score       smallint check (final_score between 0 and 100),
  created_at        timestamptz not null default now(),
  -- One guess per player per question, no edits.
  unique (player_id, question_id)
);
create index guesses_question_id_idx on public.guesses (question_id);

create table public.daily_results (
  player_id uuid not null,
  game_date date not null,
  total     integer not null default 0,
  -- Questions answered that day (voided ones included). = 5 means the day is complete.
  answered  smallint not null default 0,
  locked    boolean not null default false,
  primary key (player_id, game_date)
);
create index daily_results_game_date_idx on public.daily_results (game_date, answered);

-- Live crowd stats per question, recomputed at most every 30 seconds.
-- final = computed by the end-of-day cron and never recomputed again.
create table public.median_cache (
  question_id  uuid primary key references public.questions (id) on delete cascade,
  median       double precision not null,
  guess_count  integer not null,
  histogram    jsonb not null,   -- 24 bucket counts, median/10 .. median*10
  score_counts jsonb not null,   -- 101 counts: how many guesses score 0..100 vs this median
  final        boolean not null default false,
  updated_at   timestamptz not null default now()
);

-- Live distribution of daily totals among players who finished the day.
create table public.day_cache (
  game_date    date primary key,
  total_counts jsonb not null,   -- 501 counts: how many players totalled 0..500
  player_count integer not null,
  final        boolean not null default false,
  updated_at   timestamptz not null default now()
);

alter table public.questions     enable row level security;
alter table public.guesses       enable row level security;
alter table public.daily_results enable row level security;
alter table public.median_cache  enable row level security;
alter table public.day_cache     enable row level security;

revoke all on public.questions, public.guesses, public.daily_results,
              public.median_cache, public.day_cache
  from anon, authenticated;
