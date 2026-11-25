-- One search box for name, phone, RFC, vehicle serial number (VIN), plates and policy number, fast at
-- any size: a normalized search column (lowercase, no accents, plates without dashes) with a trigram
-- index, so `ilike '%term%'` does not scan the table. And the last time we wrote to each client as a
-- column kept by a trigger, instead of a subquery per row in the list.

create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

alter table public.contacts
  add column rfc text check (char_length(rfc) <= 13),
  add column vin text check (char_length(vin) <= 17),
  add column plates text check (char_length(plates) <= 10),
  add column last_contact_at timestamptz; -- newest message sent by the bot or the agent

-- unaccent is only stable; with the dictionary named it is safe to treat as immutable for indexing.
create function public.search_norm(t text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(t, '')))
$$;

alter table public.contacts
  add column search_text text generated always as (
    public.search_norm(name) || ' ' || wa_id || ' ' ||
    public.search_norm(rfc) || ' ' || lower(coalesce(vin, '')) || ' ' ||
    lower(replace(coalesce(plates, ''), '-', '')) || ' ' || lower(coalesce(policy_number, ''))
  ) stored;

create index contacts_search_trgm on public.contacts
  using gin (search_text extensions.gin_trgm_ops);

create function public.touch_last_contact() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.contacts
     set last_contact_at = greatest(coalesce(last_contact_at, new.created_at), new.created_at)
   where id = new.contact_id;
  return new;
end $$;

create trigger messages_touch_last_contact after insert on public.messages
  for each row when (new.sender in ('bot', 'agent'))
  execute function public.touch_last_contact();

revoke execute on function public.touch_last_contact() from public, anon, authenticated;

update public.contacts c
   set last_contact_at = m.last_at
  from (
    select contact_id, max(created_at) as last_at
      from public.messages
     where sender in ('bot', 'agent')
     group by contact_id
  ) m
 where m.contact_id = c.id;
