-- Friends (#12): add a friend by sharing your invite link. Friends see each
-- other's guesses on questions they've both answered, and a leaderboard of
-- today's totals once they've finished the day. There is no search: a friend
-- is only ever someone who opened your link.

-- Your invite link is /friends/join/<invite_code>. Made the first time you
-- open the friends page, and replaced when you reset the link.
alter table public.accounts add column invite_code text unique
  check (invite_code ~ '^[23456789abcdefghjkmnpqrstuvwxyz]{12}$');

-- One row per pair, the smaller account id first; both directions are read.
-- Deleting an account (or its Supabase user) removes its friendships.
create table public.friendships (
  account_a  uuid not null references public.accounts (id) on delete cascade,
  account_b  uuid not null references public.accounts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (account_a, account_b),
  check (account_a < account_b)
);

-- The primary key covers lookups by account_a; this covers account_b.
create index friendships_account_b_idx on public.friendships (account_b);

alter table public.friendships enable row level security;
revoke all on public.friendships from anon, authenticated;

-- Friends' guesses: one player's guesses on a few questions, for each friend.
-- The unique (player_id, question_id) index from 0001 already covers this.
