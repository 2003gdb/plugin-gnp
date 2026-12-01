-- DB-01: adopt the seven CRM columns observed on 2026-11-24, or create them on a fresh portal.
-- Existing compatible objects and values stay untouched. A partial/incompatible group is drift,
-- not permission to repair the database. Keep every check before the first DDL statement.
do $migration$
declare
  contact_columns integer;
  agent_columns integer;
  has_client_type boolean;
  expected record;
  actual record;
  labels text[];
begin
  perform pg_catalog.set_config('search_path', 'pg_catalog', true);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('DB-01:crm-follow-up', 0));
  lock table public.agents, public.contacts in access exclusive mode;

  -- The portal owns public; engine_migrator must not acquire ownership or bypass these policies.
  for expected in select * from (values
    ('agents', 'own agent row', '(id=(SELECTauth.uid()ASuid))'),
    ('contacts', 'own contacts', '(agent_id=(SELECTauth.uid()ASuid))')
  ) as tables(table_name, policy_name, expression) loop
    select c.relkind, c.relrowsecurity, c.relforcerowsecurity,
      pg_catalog.pg_get_userbyid(c.relowner) as owner,
      p.polcmd, p.polpermissive, p.polroles,
      pg_catalog.regexp_replace(pg_catalog.pg_get_expr(p.polqual, p.polrelid), '\s', '', 'g') as using_expression,
      pg_catalog.regexp_replace(pg_catalog.pg_get_expr(p.polwithcheck, p.polrelid), '\s', '', 'g') as check_expression
    into actual from pg_catalog.pg_class c
    left join pg_catalog.pg_policy p on p.polrelid = c.oid and p.polname = expected.policy_name
    where c.oid = pg_catalog.to_regclass('public.' || expected.table_name);
    if actual.relkind is distinct from 'r' or not actual.relrowsecurity
      or actual.relforcerowsecurity or actual.owner is distinct from 'postgres'
      or actual.polcmd is distinct from '*' or actual.polpermissive is distinct from true
      or actual.polroles is distinct from array['authenticated'::regrole::oid]
      or actual.using_expression is distinct from expected.expression
      or actual.check_expression is distinct from expected.expression then
      raise exception 'DB-01 schema drift: public.% ownership or RLS', expected.table_name;
    end if;
    if exists (select from pg_catalog.pg_policy p
      where p.polrelid = pg_catalog.to_regclass('public.' || expected.table_name)
        and p.polname <> expected.policy_name) then
      raise exception 'DB-01 schema drift: public.% additional RLS policy', expected.table_name;
    end if;
  end loop;

  for expected in select * from (values
    ('agents', 'agents_pkey', 'PRIMARY KEY (id)'),
    ('agents', 'agents_id_fkey', 'FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE'),
    ('contacts', 'contacts_pkey', 'PRIMARY KEY (id)'),
    ('contacts', 'contacts_agent_id_fkey', 'FOREIGN KEY (agent_id) REFERENCES public.agents(id) ON DELETE CASCADE'),
    ('contacts', 'contacts_agent_id_wa_id_key', 'UNIQUE (agent_id, wa_id)')
  ) as keys(table_name, constraint_name, definition) loop
    select pg_catalog.pg_get_constraintdef(c.oid) as definition, c.convalidated
    into actual from pg_catalog.pg_constraint c
    where c.conrelid = pg_catalog.to_regclass('public.' || expected.table_name)
      and c.conname = expected.constraint_name;
    if actual.definition is distinct from expected.definition or actual.convalidated is distinct from true then
      raise exception 'DB-01 schema drift: %', expected.constraint_name;
    end if;
  end loop;

  select count(*) into contact_columns from pg_catalog.pg_attribute
  where attrelid = 'public.contacts'::regclass and not attisdropped
    and attname in ('client_type', 'next_contact_on', 'lines', 'policy_number', 'policy_start_on', 'coverage');
  select count(*) into agent_columns from pg_catalog.pg_attribute
  where attrelid = 'public.agents'::regclass and not attisdropped and attname = 'agent_type';
  select exists(select from pg_catalog.pg_type t join pg_catalog.pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'client_type') into has_client_type;

  if contact_columns not in (0, 6) or (contact_columns = 0 and has_client_type)
    or (contact_columns = 6 and not has_client_type) then
    raise exception 'DB-01 schema drift: incomplete contact follow-up group';
  end if;
  if has_client_type then
    select array_agg(e.enumlabel::text order by e.enumsortorder) into labels
    from pg_catalog.pg_enum e where e.enumtypid = 'public.client_type'::regtype;
    if labels is distinct from array['prospecto', 'cliente', 'antiguo_cliente']::text[] then
      raise exception 'DB-01 schema drift: public.client_type';
    end if;
  end if;

  for expected in select * from (values
    ('contacts', 'client_type', 'public', 'client_type', true, '''prospecto''::public.client_type'),
    ('contacts', 'next_contact_on', 'pg_catalog', 'date', false, null),
    ('contacts', 'lines', 'pg_catalog', '_text', true, '''{}''::text[]'),
    ('contacts', 'policy_number', 'pg_catalog', 'text', false, null),
    ('contacts', 'policy_start_on', 'pg_catalog', 'date', false, null),
    ('contacts', 'coverage', 'pg_catalog', 'text', false, null),
    ('agents', 'agent_type', 'pg_catalog', 'text', false, null)
  ) as columns(table_name, column_name, type_schema, type_name, not_null, default_expression) loop
    if (expected.table_name = 'contacts' and contact_columns = 0)
      or (expected.table_name = 'agents' and agent_columns = 0) then continue; end if;
    select n.nspname, t.typname, a.attnotnull, a.attidentity, a.attgenerated,
      pg_catalog.pg_get_expr(d.adbin, d.adrelid) as default_expression
    into actual from pg_catalog.pg_attribute a
    join pg_catalog.pg_type t on t.oid = a.atttypid
    join pg_catalog.pg_namespace n on n.oid = t.typnamespace
    left join pg_catalog.pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
    where a.attrelid = pg_catalog.to_regclass('public.' || expected.table_name)
      and a.attname = expected.column_name and not a.attisdropped;
    if actual.nspname is distinct from expected.type_schema or actual.typname is distinct from expected.type_name
      or actual.attnotnull is distinct from expected.not_null or actual.attidentity is distinct from ''
      or actual.attgenerated is distinct from '' or actual.default_expression is distinct from expected.default_expression then
      raise exception 'DB-01 schema drift: public.%.%', expected.table_name, expected.column_name;
    end if;
  end loop;

  for expected in select * from (values
    ('contacts', 'contacts_lines_check', 'CHECK ((lines <@ ARRAY[''autos''::text, ''vida''::text, ''gastos_medicos''::text, ''hogar''::text, ''danos''::text, ''otro''::text]))'),
    ('contacts', 'contacts_policy_number_check', 'CHECK ((char_length(policy_number) <= 60))'),
    ('contacts', 'contacts_coverage_check', 'CHECK ((char_length(coverage) <= 500))'),
    ('agents', 'agents_agent_type_check', 'CHECK ((agent_type = ANY (ARRAY[''agente''::text, ''corredor''::text])))')
  ) as checks(table_name, constraint_name, definition) loop
    select pg_catalog.pg_get_constraintdef(c.oid) as definition, c.convalidated
    into actual from pg_catalog.pg_constraint c
    where c.conrelid = pg_catalog.to_regclass('public.' || expected.table_name)
      and c.conname = expected.constraint_name;
    if (expected.table_name = 'contacts' and contact_columns = 0)
      or (expected.table_name = 'agents' and agent_columns = 0) then
      if actual.definition is not null then
        raise exception 'DB-01 schema drift: unexpected %', expected.constraint_name;
      end if;
    elsif actual.definition is distinct from expected.definition or actual.convalidated is distinct from true then
      raise exception 'DB-01 schema drift: %', expected.constraint_name;
    end if;
  end loop;
  if exists (
    select from pg_catalog.pg_constraint c join pg_catalog.pg_attribute a
      on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
    where (c.conrelid = 'public.contacts'::regclass
        and a.attname in ('client_type', 'next_contact_on', 'lines', 'policy_number', 'policy_start_on', 'coverage')
        and c.conname not in ('contacts_lines_check', 'contacts_policy_number_check', 'contacts_coverage_check'))
      or (c.conrelid = 'public.agents'::regclass and a.attname = 'agent_type'
        and c.conname <> 'agents_agent_type_check')
  ) then raise exception 'DB-01 schema drift: unexpected follow-up constraint'; end if;

  -- All preconditions passed. A compatible deployed group takes neither of these branches.
  if contact_columns = 0 then
    create type public.client_type as enum ('prospecto', 'cliente', 'antiguo_cliente');
    alter table public.contacts
      add column client_type public.client_type not null default 'prospecto',
      add column next_contact_on date,
      add column lines text[] not null default '{}',
      add column policy_number text,
      add column policy_start_on date,
      add column coverage text,
      add constraint contacts_lines_check check (lines <@ array['autos', 'vida', 'gastos_medicos', 'hogar', 'danos', 'otro']::text[]),
      add constraint contacts_policy_number_check check (char_length(policy_number) <= 60),
      add constraint contacts_coverage_check check (char_length(coverage) <= 500);
  end if;
  if agent_columns = 0 then
    alter table public.agents add column agent_type text
      constraint agents_agent_type_check check (agent_type in ('agente', 'corredor'));
  end if;
end
$migration$;
