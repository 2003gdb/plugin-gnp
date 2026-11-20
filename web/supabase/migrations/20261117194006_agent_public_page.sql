-- Public page of each agent (/agente/<slug>): what the agent chose to show about themselves.
-- All four columns are null until the agent fills the profile step of the onboarding.

alter table public.agents
  add column slug text unique
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  add column description text check (char_length(description) <= 280),
  add column public_email text check (char_length(public_email) <= 254),
  add column city text check (char_length(city) <= 80);

-- The only read open to visitors without a session. It returns the public fields of one agent and
-- nothing else: no login email, no ids, no onboarding state. The WhatsApp number appears only once
-- a real number is connected. Tables stay closed to anon; there is no anon policy on any of them.
create function public.agent_page(p_slug text)
returns table (
  name text,
  description text,
  public_email text,
  city text,
  whatsapp_phone text
)
language sql stable security definer set search_path = '' as $$
  select
    a.name,
    a.description,
    a.public_email,
    a.city,
    case when c.status = 'connected' and c.provider = 'kapso' then c.display_phone end
  from public.agents a
  left join public.whatsapp_connections c on c.agent_id = a.id
  where a.slug = p_slug;
$$;

revoke execute on function public.agent_page(text) from public;
grant execute on function public.agent_page(text) to anon, authenticated;
