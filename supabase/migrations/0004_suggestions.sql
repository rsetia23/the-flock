-- Questions suggested by players, from the one-line form after a day's results.
-- Linked only to the player id (for the per-player limit). For a signed-in player,
-- that id also belongs to their account.

create table public.suggestions (
  id         uuid primary key default gen_random_uuid(),
  player_id  uuid not null,
  text       text not null check (char_length(text) between 1 and 280),
  created_at timestamptz not null default now()
);

-- The per-player limit counts a player's recent rows; the admin page reads the newest.
create index suggestions_player_created_idx on public.suggestions (player_id, created_at);
create index suggestions_created_idx on public.suggestions (created_at desc);

alter table public.suggestions enable row level security;
revoke all on public.suggestions from anon, authenticated;
