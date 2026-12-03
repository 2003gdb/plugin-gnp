-- Dead data out (owner, 2026-12-02): "no dejar codigo y datos muertos".
--   1. The first test bot: its messages, the contact columns only it filled (stage, pause, version,
--      last contact) and what it wrote in contacts.data. The current bot keeps its conversations in
--      the engine.
--   2. The first Excel import's copies on the contact (serie, placas, póliza, inicio, coberturas and the
--      whole rows as "Póliza N" text). Cars and policies hold the same data, every cell included.
--   3. The import's "⚠ Revisar" notes on the contact ("Borrarlas"). Notes of each policy stay.
--   4. "Próximo contacto": unused (0 contacts), and a renewal already shows in the list ("no hace falta
--      un campo editable").

-- import_portfolio refused to drop an imported contact that had messages. Without the table that check
-- goes; the rest of the function stays as it is.
do $$
declare
  v_def text := pg_get_functiondef('public.import_portfolio'::regproc);
begin
  v_def := regexp_replace(v_def,
    '\n\s*and not exists \(select 1 from public\.messages m where m\.contact_id = c\.id\)', '');
  if v_def ~ 'public\.messages' then
    raise exception 'import_portfolio still reads public.messages';
  end if;
  execute v_def;
end $$;

drop table public.messages;
drop function public.touch_last_contact();
drop type public.message_sender;

-- A cleanup, not an edit: updated_at stays, so "untouched since the import" keeps meaning that.
alter table public.contacts disable trigger contacts_touch;
update public.contacts c
  set data = c.data - array(
    select k from jsonb_object_keys(c.data) k
    where k in ('nombre', 'marca', 'modelo', 'anio', 'codigo_postal', '_paso', '⚠ Revisar')
      or k like 'Póliza %')
  where jsonb_typeof(c.data) = 'object' and exists (
    select 1 from jsonb_object_keys(c.data) k
    where k in ('nombre', 'marca', 'modelo', 'anio', 'codigo_postal', '_paso', '⚠ Revisar')
      or k like 'Póliza %');
alter table public.contacts enable trigger contacts_touch;

-- Search by serie, placas or póliza goes through cars and policies (agent_portfolio_matches).
alter table public.contacts
  drop column search_text,
  drop column vin,
  drop column plates,
  drop column policy_number,
  drop column policy_start_on,
  drop column coverage,
  drop column stage,
  drop column bot_paused,
  drop column bot_version,
  drop column last_contact_at,
  drop column last_message_at,
  drop column next_contact_on;
drop type public.contact_stage;

alter table public.contacts add column search_text text generated always as (
  public.search_norm(name) || ' ' || coalesce(wa_id, '') || ' ' || public.search_norm(rfc)
) stored;
create index contacts_search_trgm on public.contacts using gin (search_text extensions.gin_trgm_ops);
