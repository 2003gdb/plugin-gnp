-- B1 / DB-01: reproduce the search/contact additions observed on 2026-11-29.
-- Adopt a compatible deployed group without replacing its function, index, columns or values.
-- Check every known object before DDL; an incomplete or incompatible group needs human review.
do $migration$
declare
  column_count integer;
  function_oid oid;
  expected record;
  actual record;
  function_body constant text := E'\n  select lower(extensions.unaccent(''extensions.unaccent''::regdictionary, coalesce(t, '''')))\n';
  generated_expression constant text := '((((((((((public.search_norm(name) || '' ''::text) || wa_id) || '' ''::text) || public.search_norm(rfc)) || '' ''::text) || lower(COALESCE(vin, ''''::text))) || '' ''::text) || lower(replace(COALESCE(plates, ''''::text), ''-''::text, ''''::text))) || '' ''::text) || lower(COALESCE(policy_number, ''''::text)))';
begin
  perform pg_catalog.set_config('search_path', 'pg_catalog', true);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('B1:crm-search', 0));
  lock table public.contacts in access exclusive mode;

  select count(*) into column_count from pg_catalog.pg_attribute
  where attrelid = 'public.contacts'::regclass and not attisdropped
    and attname in ('rfc', 'vin', 'plates', 'last_contact_at', 'search_text');
  if column_count not in (0, 5) then
    raise exception 'B1 schema drift: incomplete contact search group';
  end if;
  if exists (select from pg_catalog.pg_namespace where nspname = 'extensions') then
    if exists (select from pg_catalog.pg_namespace where nspname = 'extensions'
      and pg_catalog.pg_get_userbyid(nspowner) <> 'postgres')
      or not pg_catalog.has_schema_privilege('anon', 'extensions', 'usage')
      or not pg_catalog.has_schema_privilege('authenticated', 'extensions', 'usage')
      or not pg_catalog.has_schema_privilege('service_role', 'extensions', 'usage') then
      raise exception 'B1 schema drift: extensions schema permissions';
    end if;
  end if;

  for expected in select * from (values ('pg_trgm', '1.6'), ('unaccent', '1.1'))
    as extensions(name, version) loop
    select e.extversion, n.nspname into actual from pg_catalog.pg_extension e
    join pg_catalog.pg_namespace n on n.oid = e.extnamespace where e.extname = expected.name;
    if found then
      if actual.extversion is distinct from expected.version or actual.nspname is distinct from 'extensions' then
        raise exception 'B1 schema drift: extension %', expected.name;
      end if;
    elsif column_count = 5 then
      raise exception 'B1 schema drift: missing extension %', expected.name;
    elsif not exists (select from pg_catalog.pg_available_extension_versions
      where name = expected.name and version = expected.version) then
      raise exception 'B1 prerequisite unavailable: extension %', expected.name;
    end if;
  end loop;

  function_oid := pg_catalog.to_regprocedure('public.search_norm(text)');
  if function_oid is not null then
    select l.lanname, p.prosrc, p.provolatile, p.proisstrict, p.prosecdef, p.proparallel,
      p.proconfig, p.proretset, p.proleakproof, p.prokind, p.pronargdefaults,
      p.prorettype, pg_catalog.pg_get_userbyid(p.proowner) as owner,
      pg_catalog.pg_get_function_arguments(p.oid) as arguments,
      array(select coalesce(r.rolname, 'PUBLIC') || ':' || a.privilege_type || ':' || a.is_grantable::text
        from pg_catalog.aclexplode(coalesce(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
        left join pg_catalog.pg_roles r on r.oid = a.grantee
        order by 1) as permissions
    into actual from pg_catalog.pg_proc p join pg_catalog.pg_language l on l.oid = p.prolang
    where p.oid = function_oid;
    if actual.lanname is distinct from 'sql' or actual.prosrc is distinct from function_body
      or actual.provolatile is distinct from 'i' or actual.proisstrict
      or actual.prosecdef or actual.proparallel is distinct from 's'
      or actual.proconfig is distinct from array['search_path=""']::text[]
      or actual.proretset or actual.proleakproof or actual.prokind is distinct from 'f'
      or actual.pronargdefaults <> 0 or actual.prorettype <> 'text'::regtype
      or actual.owner is distinct from 'postgres' or actual.arguments is distinct from 't text'
      or actual.permissions is distinct from array[
        'PUBLIC:EXECUTE:false', 'anon:EXECUTE:false', 'authenticated:EXECUTE:false',
        'postgres:EXECUTE:false', 'service_role:EXECUTE:false'
      ]::text[] then
      raise exception 'B1 schema drift: public.search_norm(text)';
    end if;
  elsif column_count = 5 then
    raise exception 'B1 schema drift: missing public.search_norm(text)';
  end if;

  if column_count = 5 then
    for expected in select * from (values
      ('rfc', 'text', ''), ('vin', 'text', ''), ('plates', 'text', ''),
      ('last_contact_at', 'timestamptz', ''), ('search_text', 'text', 's')
    ) as columns(name, type_name, generated) loop
      select n.nspname, t.typname, a.attnotnull, a.attidentity, a.attgenerated,
        pg_catalog.pg_get_expr(d.adbin, d.adrelid) as expression
      into actual from pg_catalog.pg_attribute a join pg_catalog.pg_type t on t.oid = a.atttypid
      join pg_catalog.pg_namespace n on n.oid = t.typnamespace
      left join pg_catalog.pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
      where a.attrelid = 'public.contacts'::regclass and a.attname = expected.name and not a.attisdropped;
      if actual.nspname is distinct from 'pg_catalog' or actual.typname is distinct from expected.type_name
        or actual.attnotnull or actual.attidentity is distinct from ''
        or actual.attgenerated is distinct from expected.generated
        or actual.expression is distinct from (case when expected.generated = 's' then generated_expression else null end) then
        raise exception 'B1 schema drift: public.contacts.%', expected.name;
      end if;
    end loop;
  end if;

  for expected in select * from (values
    ('contacts_rfc_check', 'CHECK ((char_length(rfc) <= 13))'),
    ('contacts_vin_check', 'CHECK ((char_length(vin) <= 17))'),
    ('contacts_plates_check', 'CHECK ((char_length(plates) <= 10))')
  ) as checks(name, definition) loop
    select pg_catalog.pg_get_constraintdef(c.oid) as definition, c.convalidated into actual
    from pg_catalog.pg_constraint c where c.conrelid = 'public.contacts'::regclass and c.conname = expected.name;
    if (column_count = 0 and actual.definition is not null)
      or (column_count = 5 and (actual.definition is distinct from expected.definition or not actual.convalidated)) then
      raise exception 'B1 schema drift: %', expected.name;
    end if;
  end loop;
  if exists (select from pg_catalog.pg_constraint c join pg_catalog.pg_attribute a
    on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
    where c.conrelid = 'public.contacts'::regclass
      and a.attname in ('rfc', 'vin', 'plates', 'last_contact_at', 'search_text')
      and c.conname not in ('contacts_rfc_check', 'contacts_vin_check', 'contacts_plates_check')) then
    raise exception 'B1 schema drift: unexpected contact search constraint';
  end if;

  select pg_catalog.pg_get_indexdef(i.indexrelid) as definition, i.indisvalid, i.indisready
    into actual from pg_catalog.pg_index i where i.indexrelid = pg_catalog.to_regclass('public.contacts_search_trgm');
  if (column_count = 0 and pg_catalog.to_regclass('public.contacts_search_trgm') is not null)
    or (column_count = 5 and (actual.definition is distinct from
      'CREATE INDEX contacts_search_trgm ON public.contacts USING gin (search_text extensions.gin_trgm_ops)'
      or not actual.indisvalid or not actual.indisready)) then
    raise exception 'B1 schema drift: contacts_search_trgm';
  end if;

  -- No existing object is replaced. If any later operation fails, the whole statement rolls back.
  if not exists (select from pg_catalog.pg_namespace where nspname = 'extensions') then
    create schema extensions;
    grant usage on schema extensions to anon, authenticated, service_role;
    if exists (select from pg_catalog.pg_roles where rolname = 'dashboard_user') then
      grant usage, create on schema extensions to dashboard_user;
    end if;
  end if;
  for expected in select * from (values ('pg_trgm', '1.6'), ('unaccent', '1.1'))
    as extensions(name, version) loop
    if not exists (select from pg_catalog.pg_extension where extname = expected.name) then
      execute pg_catalog.format('create extension %I with schema extensions version %L', expected.name, expected.version);
    end if;
  end loop;
  if function_oid is null then
    execute $ddl$create function public.search_norm(t text) returns text
      language sql immutable parallel safe set search_path to '' as $function$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(t, '')))
$function$$ddl$;
    grant execute on function public.search_norm(text) to anon, authenticated, service_role;
  end if;
  if column_count = 0 then
    alter table public.contacts
      add column rfc text constraint contacts_rfc_check check (char_length(rfc) <= 13),
      add column vin text constraint contacts_vin_check check (char_length(vin) <= 17),
      add column plates text constraint contacts_plates_check check (char_length(plates) <= 10),
      add column last_contact_at timestamptz,
      add column search_text text generated always as (
        public.search_norm(name) || ' ' || wa_id || ' ' || public.search_norm(rfc) || ' '
        || lower(coalesce(vin, '')) || ' ' || lower(replace(coalesce(plates, ''), '-', ''))
        || ' ' || lower(coalesce(policy_number, ''))
      ) stored;
    create index contacts_search_trgm on public.contacts using gin (search_text extensions.gin_trgm_ops);
  end if;
end
$migration$;
