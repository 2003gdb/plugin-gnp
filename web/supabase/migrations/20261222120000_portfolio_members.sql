-- Several accounts per client portfolio. The agent who signed up owns the portfolio (agents.id) and
-- can add accounts; each added account is a row here and sees and does everything the owner does.
--
--   auth user ──┬─ is an agent ───────────────► portfolio = agents.id
--               └─ is in portfolio_members ───► portfolio = portfolio_members.agent_id
--
-- public.current_agent_id() answers "which portfolio is this session" for RLS, and the access
-- token hook puts the same id in tenant_id so the engine sees members as the owner's tenant.

create table public.portfolio_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  email text not null,
  created_at timestamptz not null default now()
);
create index portfolio_members_agent_idx on public.portfolio_members (agent_id, created_at);

alter table public.portfolio_members enable row level security;
revoke all on public.portfolio_members from public, anon, authenticated;
grant select on public.portfolio_members to authenticated;

-- The portfolio of the signed-in user: their own agent row, else the portfolio they were added to.
create or replace function public.current_agent_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select a.id from public.agents a where a.id = auth.uid()),
    (select m.agent_id from public.portfolio_members m where m.user_id = auth.uid())
  )
$$;
revoke all on function public.current_agent_id() from public, anon;
grant execute on function public.current_agent_id() to authenticated;

create policy "portfolio members" on public.portfolio_members for select to authenticated
  using (agent_id = (select public.current_agent_id()));

-- Every portfolio policy now follows the portfolio instead of the signed-in user id.
alter policy "own agent row" on public.agents
  using (id = (select public.current_agent_id()))
  with check (id = (select public.current_agent_id()));
alter policy "own contacts" on public.contacts
  using (agent_id = (select public.current_agent_id()))
  with check (agent_id = (select public.current_agent_id()));
alter policy "own policies" on public.policies
  using (agent_id = (select public.current_agent_id()))
  with check (agent_id = (select public.current_agent_id()));
alter policy "own policy people" on public.policy_people
  using (agent_id = (select public.current_agent_id()))
  with check (agent_id = (select public.current_agent_id()));
alter policy "own vehicles" on public.vehicles
  using (agent_id = (select public.current_agent_id()))
  with check (agent_id = (select public.current_agent_id()));
alter policy "own field changes" on public.field_changes
  using (agent_id = (select public.current_agent_id()));
alter policy "own client documents" on public.client_documents
  using (agent_id = (select public.current_agent_id()));
alter policy "own connection, read only" on public.whatsapp_connections
  using (agent_id = (select public.current_agent_id()));

-- An account the portal creates for a portfolio carries portfolio_agent_id in app_metadata (only
-- the server can set it). It joins that portfolio instead of starting a new agent.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  portfolio uuid := nullif(new.raw_app_meta_data ->> 'portfolio_agent_id', '')::uuid;
begin
  if portfolio is not null then
    insert into public.portfolio_members (user_id, agent_id, name, email)
    values (new.id, portfolio, coalesce(nullif(new.raw_user_meta_data ->> 'name', ''), new.email),
      coalesce(new.email, ''));
    return new;
  end if;
  insert into public.agents (id, name, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', ''), coalesce(new.email, ''));
  insert into public.whatsapp_connections (agent_id) values (new.id);
  return new;
end $$;

-- Same hook as insurance-agent-platform's 20261113130100, plus members: they get the owner's tenant.
create or replace function engine_supabase.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  claims jsonb := (event -> 'claims') - 'tenant_id' - 'app_role';
  agent_id uuid;
begin
  select coalesce(
    (select a.id from public.agents a where a.id = (event ->> 'user_id')::uuid),
    (select m.agent_id from public.portfolio_members m where m.user_id = (event ->> 'user_id')::uuid)
  ) into agent_id;

  if agent_id is not null then
    claims := claims || jsonb_build_object('tenant_id', agent_id, 'app_role', 'agent_owner');
  end if;

  return jsonb_build_object('claims', claims);
exception when undefined_table or undefined_column then
  raise warning 'engine_supabase.custom_access_token_hook: % (%); token issued without tenant_id', sqlerrm, sqlstate;
  return jsonb_build_object('claims', claims);
end
$$;
