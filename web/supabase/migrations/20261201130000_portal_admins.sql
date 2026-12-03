-- Accounts that may open /admin (read-only "ver como" another agent). The owners in ADMIN_USER_IDS grant
-- and revoke rows from the portal. Only the server reads or writes it (service key): RLS is on with no
-- policy, so the Data API never shows it to agents.
create table public.portal_admins (
  user_id uuid primary key references public.agents (id) on delete cascade,
  granted_by uuid not null,
  granted_at timestamptz not null default now()
);
alter table public.portal_admins enable row level security;
revoke all on public.portal_admins from anon, authenticated;
