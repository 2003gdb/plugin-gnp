-- The first test bot is gone. The owner asked to remove its data from the database too (2026-12-02):
-- "no dejar codigo y datos muertos". Its messages, the contact columns only it filled (stage, pause,
-- version, last contact) and what it wrote in contacts.data go away. The current bot keeps its
-- conversations in the engine.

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

update public.contacts
  set data = data - array['nombre', 'marca', 'modelo', 'anio', 'codigo_postal', '_paso']
  where data ?| array['nombre', 'marca', 'modelo', 'anio', 'codigo_postal', '_paso'];

alter table public.contacts
  drop column stage,
  drop column bot_paused,
  drop column bot_version,
  drop column last_contact_at,
  drop column last_message_at;
drop type public.contact_stage;
