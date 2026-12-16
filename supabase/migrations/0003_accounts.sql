-- Optional accounts (#2): a Google sign-in through Supabase Auth, linked to a player id.
-- The player id stays the game's source of truth; an account only says which
-- player a signed-in person is. The email stays in auth.users and isn't copied.

create table public.accounts (
  id           uuid primary key default gen_random_uuid(),
  -- Deleting the Supabase user deletes the account with it.
  auth_user_id uuid not null unique references auth.users (id) on delete cascade,
  player_id    uuid not null unique,
  -- For friends groups later (#12). Shown only to friends.
  display_name text check (char_length(display_name) between 1 and 30),
  created_at   timestamptz not null default now()
);

alter table public.accounts enable row level security;
revoke all on public.accounts from anon, authenticated;

-- Fold a device's history into an account's player in one transaction (see
-- planMerge in lib/game/merge.ts). move_dates: days only the device played,
-- whose guesses and results move to the account. swap_dates: days both
-- played where the device did better, whose rows trade places. No row is
-- deleted, so every guess still counts in its day's crowd and no final score
-- changes. If the account's player gained a guess on a move date meanwhile,
-- the unique (player_id, question_id) constraint fails the whole merge.
create function public.merge_player_days(
  from_player uuid,
  to_player   uuid,
  move_dates  date[],
  swap_dates  date[]
) returns void
language plpgsql
set search_path = public
as $$
declare
  parked uuid := gen_random_uuid();
begin
  if from_player = to_player then
    return;
  end if;

  update guesses g set player_id = to_player
    from questions q
   where g.question_id = q.id and g.player_id = from_player and q.game_date = any (move_dates);
  update daily_results set player_id = to_player
   where player_id = from_player and game_date = any (move_dates);

  -- Swap through a parked id, since both players have rows on these days.
  update guesses g set player_id = parked
    from questions q
   where g.question_id = q.id and g.player_id = to_player and q.game_date = any (swap_dates);
  update guesses g set player_id = to_player
    from questions q
   where g.question_id = q.id and g.player_id = from_player and q.game_date = any (swap_dates);
  update guesses set player_id = from_player where player_id = parked;

  update daily_results set player_id = parked
   where player_id = to_player and game_date = any (swap_dates);
  update daily_results set player_id = to_player
   where player_id = from_player and game_date = any (swap_dates);
  update daily_results set player_id = from_player where player_id = parked;
end;
$$;

revoke all on function public.merge_player_days(uuid, uuid, date[], date[]) from public, anon, authenticated;
