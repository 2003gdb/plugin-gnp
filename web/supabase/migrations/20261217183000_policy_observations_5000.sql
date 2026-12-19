-- Observaciones takes up to 5000 characters (owner, Observaciones tab, 2026-12-15), but the column
-- kept its original 2000-character check, so a longer note failed to save with code 23514.
alter table public.policies
  drop constraint policies_observations_check,
  add constraint policies_observations_check check (char_length(observations) <= 5000);
