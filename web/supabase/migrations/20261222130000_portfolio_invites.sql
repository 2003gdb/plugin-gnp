-- Supabase creates the auth user first and writes app_metadata in a later step, so the new-user
-- trigger cannot read the portfolio from it. The server writes the invite here, by email, right
-- before creating the account; the trigger turns it into a portfolio member and deletes it.
create table public.portfolio_invites (
  email text primary key check (email = lower(email)),
  agent_id uuid not null references public.agents (id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  created_at timestamptz not null default now()
);
alter table public.portfolio_invites enable row level security;
revoke all on public.portfolio_invites from public, anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  invite public.portfolio_invites%rowtype;
begin
  delete from public.portfolio_invites i where i.email = lower(new.email) returning * into invite;
  if found then
    insert into public.portfolio_members (user_id, agent_id, name, email)
    values (new.id, invite.agent_id, invite.name, coalesce(new.email, ''));
    return new;
  end if;
  insert into public.agents (id, name, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', ''), coalesce(new.email, ''));
  insert into public.whatsapp_connections (agent_id) values (new.id);
  return new;
end $$;
