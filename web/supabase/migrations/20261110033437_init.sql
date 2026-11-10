-- Portal for insurance agents: agents, their WhatsApp connection, CRM contacts and messages.
-- Every row belongs to one agent. Row level security keeps agents apart.
-- Webhooks (Kapso, simulator) write with the service role key, which bypasses RLS.

create type public.connection_status as enum ('pending', 'connected', 'disconnected');
create type public.contact_stage as enum ('nuevo', 'en_proceso', 'listo', 'cotizado', 'cerrado');
create type public.message_sender as enum ('customer', 'bot', 'agent');

-- One row per auth user, created by trigger on signup.
create table public.agents (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  email text not null default '',
  onboarding_step smallint not null default 1, -- 1 connect WhatsApp, 2 try the bot, 3 done
  bot_enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.whatsapp_connections (
  agent_id uuid primary key references public.agents (id) on delete cascade,
  provider text not null default 'kapso', -- 'kapso' or 'test'
  status public.connection_status not null default 'pending',
  display_phone text,
  phone_number_id text unique, -- Meta phone number id, routes webhooks to the agent
  kapso_customer_id text,
  connected_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents (id) on delete cascade,
  wa_id text not null, -- customer's WhatsApp number (digits) or a simulator id
  name text not null default '',
  stage public.contact_stage not null default 'nuevo',
  data jsonb not null default '{}'::jsonb, -- answers the bot collected
  bot_paused boolean not null default false,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (agent_id, wa_id)
);
create index contacts_agent_recent on public.contacts (agent_id, last_message_at desc nulls last);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  sender public.message_sender not null,
  body text not null,
  provider_message_id text unique, -- WhatsApp message id, used to drop duplicate webhooks
  created_at timestamptz not null default now()
);
create index messages_contact_time on public.messages (contact_id, created_at);

-- updated_at bookkeeping
create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger contacts_touch before update on public.contacts
  for each row execute function public.touch_updated_at();
create trigger whatsapp_connections_touch before update on public.whatsapp_connections
  for each row execute function public.touch_updated_at();

-- Create the agent row when someone signs up. Name comes from sign up metadata.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.agents (id, name, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', ''), coalesce(new.email, ''));
  insert into public.whatsapp_connections (agent_id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Trigger functions are not meant to be called through the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.touch_updated_at() from public, anon, authenticated;

-- Row level security: an agent sees and edits only their own rows.
alter table public.agents enable row level security;
alter table public.whatsapp_connections enable row level security;
alter table public.contacts enable row level security;
alter table public.messages enable row level security;

create policy "own agent row" on public.agents
  for all to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- Read only for agents: phone_number_id routes webhooks, so only the server (service key) may set it.
-- Otherwise an agent could pre-claim another agent's number and receive their customers' messages.
create policy "own connection, read only" on public.whatsapp_connections
  for select to authenticated using (agent_id = (select auth.uid()));
create policy "own contacts" on public.contacts
  for all to authenticated using (agent_id = (select auth.uid())) with check (agent_id = (select auth.uid()));
create policy "own messages" on public.messages
  for all to authenticated using (agent_id = (select auth.uid())) with check (agent_id = (select auth.uid()));
