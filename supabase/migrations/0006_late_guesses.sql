-- Playing past days late (#20). A signed-in player can answer a question from
-- a day that has closed, scored once against that day's final median.
--
-- Kept apart from `guesses` on purpose: nothing that builds the crowd, the
-- scores, the ranks or the streaks (median_cache, daily_results, day_cache)
-- ever reads this table, so a late play can't change a closed day.

create table public.late_guesses (
  id          uuid primary key default gen_random_uuid(),
  player_id   uuid not null,
  question_id uuid not null references public.questions (id) on delete cascade,
  -- The question's day, copied so a player's late days are one query.
  game_date   date not null,
  value       bigint not null check (value > 0),
  -- Final when written: the day's median is locked before late play opens.
  score       smallint not null check (score between 0 and 100),
  created_at  timestamptz not null default now(),
  -- One late guess per player per question, no edits.
  unique (player_id, question_id)
);

-- The unique index covers lookups by player and question; this covers a player's late days.
create index late_guesses_player_date_idx on public.late_guesses (player_id, game_date);

alter table public.late_guesses enable row level security;
revoke all on public.late_guesses from anon, authenticated;
