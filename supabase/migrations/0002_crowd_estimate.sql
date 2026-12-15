-- The admin's guess at the crowd's median. Early scores start from it: it counts as a
-- few pretend guesses that fade out by 15 real ones. Never sent to players.
-- Null (questions seeded before this) = early players are scored against each other alone.
-- Re-run scripts/generate-seed.mjs on a schedule with estimates to fill these in.
alter table public.questions
  add column crowd_estimate bigint check (crowd_estimate > 0);
