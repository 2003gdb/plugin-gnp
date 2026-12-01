-- CRM-01 / DB-01: reconcile the independently applied Carlos and engine portal histories.
-- Historical SQL is immutable. The local reconciler records adopted SQL separately from executed SQL.
-- Last-contact metadata belongs to this legacy agenda; it does not identify an engine subject/case.
do $migration$
declare
  actual record;
  expected record;
  legacy_page oid := pg_catalog.to_regprocedure('public.agent_page(text)');
  touch_function oid := pg_catalog.to_regprocedure('public.touch_last_contact()');
  touch_trigger oid;
  old_body constant text := E'\nbegin\n  update public.contacts\n     set last_contact_at = greatest(coalesce(last_contact_at, new.created_at), new.created_at)\n   where id = new.contact_id;\n  return new;\nend ';
  new_body constant text := E'\nbegin\n  update public.contacts\n     set last_contact_at = greatest(coalesce(last_contact_at, new.created_at), new.created_at)\n   where id = new.contact_id and agent_id = new.agent_id;\n  return new;\nend ';
  page_body constant text := E'\n  select\n    a.name,\n    a.description,\n    a.public_email,\n    a.city,\n    case when c.status = ''connected'' and c.provider = ''kapso'' then c.display_phone end\n  from public.agents a\n  left join public.whatsapp_connections c on c.agent_id = a.id\n  where a.slug = p_slug;\n';
begin
  perform pg_catalog.set_config('search_path', 'pg_catalog', true);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('portal-history-reconciliation', 0));
  lock table public.contacts, public.messages in access exclusive mode;

  if legacy_page is not null then
    select p.*, l.lanname, pg_catalog.pg_get_userbyid(p.proowner) as owner into actual
      from pg_catalog.pg_proc p join pg_catalog.pg_language l on l.oid=p.prolang where p.oid=legacy_page;
    if actual.prosrc is distinct from page_body or actual.lanname <> 'sql'
      or actual.owner <> 'postgres' or not actual.prosecdef or actual.provolatile <> 's'
      or actual.proconfig is distinct from array['search_path=""']::text[] then
      raise exception 'Portal history drift: public.agent_page(text)';
    end if;
  end if;

  if touch_function is not null then
    select p.*, l.lanname, pg_catalog.pg_get_userbyid(p.proowner) as owner into actual
      from pg_catalog.pg_proc p join pg_catalog.pg_language l on l.oid=p.prolang where p.oid=touch_function;
    if actual.prosrc not in (old_body, new_body) or actual.lanname <> 'plpgsql'
      or actual.owner <> 'postgres' or not actual.prosecdef or actual.provolatile <> 'v'
      or actual.prorettype <> 'trigger'::regtype or actual.proretset or actual.proisstrict
      or actual.proparallel <> 'u' or actual.proleakproof or actual.pronargs <> 0
      or actual.proconfig is distinct from array['search_path=""']::text[]
      or pg_catalog.has_function_privilege('anon', touch_function, 'execute')
      or pg_catalog.has_function_privilege('authenticated', touch_function, 'execute') then
      raise exception 'Portal history drift: public.touch_last_contact()';
    end if;
  end if;
  select t.oid, t.tgfoid, t.tgtype, t.tgenabled, t.tgnargs,
    pg_catalog.regexp_replace(pg_catalog.pg_get_triggerdef(t.oid), '\s', '', 'g') as definition
    into actual from pg_catalog.pg_trigger t
    where t.tgrelid='public.messages'::regclass and t.tgname='messages_touch_last_contact';
  touch_trigger := actual.oid;
  if (touch_function is null) <> (touch_trigger is null) then
    raise exception 'Portal history drift: incomplete last-contact trigger';
  end if;
  if touch_trigger is not null and (actual.tgfoid is distinct from touch_function
    or actual.tgtype <> 5 or actual.tgenabled <> 'O' or actual.tgnargs <> 0
    or actual.definition is distinct from
      'CREATETRIGGERmessages_touch_last_contactAFTERINSERTONpublic.messagesFOREACHROWWHEN((new.sender=ANY(ARRAY[''bot''::public.message_sender,''agent''::public.message_sender])))EXECUTEFUNCTIONpublic.touch_last_contact()') then
    raise exception 'Portal history drift: messages_touch_last_contact';
  end if;

  -- Preserve the existing message policy roles/commands. Only the relationship check is tightened.
  if (select count(*) from pg_catalog.pg_policy where polrelid='public.messages'::regclass) <> 4 then
    raise exception 'Portal history drift: messages policies';
  end if;
  for expected in select * from (values
    ('own messages, read', 'r', '(agent_id=(SELECTauth.uid()ASuid))', null),
    ('own messages, delete', 'd', '(agent_id=(SELECTauth.uid()ASuid))', null),
    ('own agent messages, insert', 'a', null, '((agent_id=(SELECTauth.uid()ASuid))AND(sender=''agent''::public.message_sender))'),
    ('own agent messages, update', 'w', '((agent_id=(SELECTauth.uid()ASuid))AND(sender=''agent''::public.message_sender))', '((agent_id=(SELECTauth.uid()ASuid))AND(sender=''agent''::public.message_sender))')
  ) as policies(name, command, using_expression, check_expression) loop
    select p.polcmd, p.polroles, p.polpermissive,
      pg_catalog.regexp_replace(pg_catalog.pg_get_expr(p.polqual,p.polrelid), '\s', '', 'g') as using_expression,
      pg_catalog.regexp_replace(pg_catalog.pg_get_expr(p.polwithcheck,p.polrelid), '\s', '', 'g') as check_expression
      into actual from pg_catalog.pg_policy p where p.polrelid='public.messages'::regclass and p.polname=expected.name;
    if actual.polcmd::text is distinct from expected.command
      or actual.polroles is distinct from array['authenticated'::regrole::oid]
      or not actual.polpermissive or actual.using_expression is distinct from expected.using_expression
      or (actual.check_expression is distinct from expected.check_expression
        and actual.check_expression is distinct from
          '((agent_id=(SELECTauth.uid()ASuid))AND(sender=''agent''::public.message_sender)AND(EXISTS(SELECT1FROMpublic.contactsWHERE((contacts.id=messages.contact_id)AND(contacts.agent_id=messages.agent_id)))))') then
      raise exception 'Portal history drift: message policy %', expected.name;
    end if;
  end loop;
  if (select pg_catalog.pg_get_userbyid(relowner) <> 'postgres' or not relrowsecurity
      or relforcerowsecurity from pg_catalog.pg_class where oid='public.messages'::regclass) then
    raise exception 'Portal history drift: messages ownership or RLS';
  end if;

  -- Every known side effect was checked above. Nothing infers relationships from phone or names.
  if legacy_page is not null then drop function public.agent_page(text); end if;
  if touch_function is null then
    execute $ddl$create function public.touch_last_contact() returns trigger
      language plpgsql security definer set search_path = '' as $function$
begin
  update public.contacts
     set last_contact_at = greatest(coalesce(last_contact_at, new.created_at), new.created_at)
   where id = new.contact_id and agent_id = new.agent_id;
  return new;
end $function$$ddl$;
    revoke execute on function public.touch_last_contact() from public, anon, authenticated;
    create trigger messages_touch_last_contact after insert on public.messages
      for each row when (new.sender in ('bot','agent')) execute function public.touch_last_contact();
  else
    execute $ddl$create or replace function public.touch_last_contact() returns trigger
      language plpgsql security definer set search_path = '' as $function$
begin
  update public.contacts
     set last_contact_at = greatest(coalesce(last_contact_at, new.created_at), new.created_at)
   where id = new.contact_id and agent_id = new.agent_id;
  return new;
end $function$$ddl$;
  end if;
  alter policy "own agent messages, insert" on public.messages with check (
    agent_id=(select auth.uid()) and sender='agent' and exists (
      select 1 from public.contacts where contacts.id=messages.contact_id and contacts.agent_id=messages.agent_id));
  alter policy "own agent messages, update" on public.messages with check (
    agent_id=(select auth.uid()) and sender='agent' and exists (
      select 1 from public.contacts where contacts.id=messages.contact_id and contacts.agent_id=messages.agent_id));

  update public.contacts c set last_contact_at=m.last_at from (
    select contact_id,agent_id,max(created_at) as last_at from public.messages
      where sender in ('bot','agent') group by contact_id,agent_id
  ) m where m.contact_id=c.id and m.agent_id=c.agent_id
    and (c.last_contact_at is null or m.last_at>c.last_contact_at);
end
$migration$;
