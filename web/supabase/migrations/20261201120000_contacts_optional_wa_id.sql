-- Clients imported from an agent's Excel may have no WhatsApp number. wa_id becomes optional so they
-- still appear in the CRM. unique (agent_id, wa_id) stays: NULLs are distinct, so many contacts may lack it.
-- search_text concatenated wa_id directly; a NULL would blank the whole text and hide the client from
-- search, so it is rebuilt with coalesce. Same expression otherwise, same trigram index.
alter table public.contacts alter column wa_id drop not null;

drop index if exists public.contacts_search_trgm;
alter table public.contacts drop column search_text;
alter table public.contacts
  add column search_text text generated always as (
    public.search_norm(name) || ' ' || coalesce(wa_id, '') || ' ' ||
    public.search_norm(rfc) || ' ' || lower(coalesce(vin, '')) || ' ' ||
    lower(replace(coalesce(plates, ''), '-', '')) || ' ' || lower(coalesce(policy_number, ''))
  ) stored;
create index contacts_search_trgm on public.contacts
  using gin (search_text extensions.gin_trgm_ops);
