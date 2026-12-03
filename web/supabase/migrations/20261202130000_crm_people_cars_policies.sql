-- People, cars and policies of an agent's clients (docs/portal/crm-groups-cars-policies.md).
--   contacts       one row per person; group_main_id points to the main person of their group
--   vehicles       a car, stored once; it has policies over time
--   policies       one policy of one car and one term; policy_people says who is contratante, conductor...
--   field_changes  every edit of a watched column: who, when, old and new value
-- Agents read and write only their own rows (RLS). Nothing is deleted from the portal: a policy is marked
-- cancelled and a car "no longer insured". Composite foreign keys keep every link inside one agent.

-- 1. People --------------------------------------------------------------------------------------------
alter table public.contacts add constraint contacts_agent_id_id_key unique (agent_id, id);

alter table public.contacts
  add column group_main_id uuid,
  add column first_names text check (char_length(first_names) <= 120),
  add column last_name_1 text check (char_length(last_name_1) <= 80),
  add column last_name_2 text check (char_length(last_name_2) <= 80),
  add column person_type text check (person_type in ('fisica', 'moral')),
  add column birth_date date,
  add column gender text check (gender in ('femenino', 'masculino')),
  add column nationality text check (char_length(nationality) <= 60),
  add column birth_country text check (char_length(birth_country) <= 60),
  add column email text check (char_length(email) <= 254),
  add column phone text check (char_length(phone) <= 20),
  add column phone_type text check (phone_type in ('celular', 'fax', 'laboral', 'nextel', 'particular')),
  add column address_type text check (address_type in ('apartado_postal', 'casa', 'fiscal', 'oficina')),
  add column street text check (char_length(street) <= 200),
  add column ext_number text check (char_length(ext_number) <= 20),
  add column int_number text check (char_length(int_number) <= 20),
  add column postal_code text check (char_length(postal_code) <= 10),
  add column colony text check (char_length(colony) <= 120),
  add column municipality text check (char_length(municipality) <= 120),
  add column state text check (char_length(state) <= 60),
  add column country text check (char_length(country) <= 60),
  add column business_name text check (char_length(business_name) <= 200),
  add column incorporation_date date,
  add column mercantile_folio text check (char_length(mercantile_folio) <= 60),
  add column pep boolean,
  add column pep_agency text check (char_length(pep_agency) <= 200),
  add column pep_role text check (char_length(pep_role) <= 200),
  add column fiscal_regime text check (char_length(fiscal_regime) <= 120),
  add column fiscal_name text check (char_length(fiscal_name) <= 200),
  add column fiscal_address_same boolean,
  add column fiscal_address jsonb,
  -- Columns of the agent's Excel that are not a field yet ("Más datos"), title -> value.
  add column extra jsonb not null default '{}'::jsonb,
  add constraint contacts_group_main_not_self check (group_main_id <> id),
  add constraint contacts_group_main_fkey foreign key (agent_id, group_main_id)
    references public.contacts (agent_id, id) on delete set null (group_main_id);

create index contacts_group_main_idx on public.contacts (agent_id, group_main_id)
  where group_main_id is not null;

-- 2. Cars ----------------------------------------------------------------------------------------------
create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents (id) on delete cascade,
  contact_id uuid,
  vin text check (char_length(vin) <= 30),
  plates text check (char_length(plates) <= 15),
  engine_number text check (char_length(engine_number) <= 40),
  brand text check (char_length(brand) <= 60),
  sub_brand text check (char_length(sub_brand) <= 80),
  description text check (char_length(description) <= 200),
  model_year smallint check (model_year between 1900 and 2100),
  vehicle_type text check (vehicle_type in ('automovil', 'camion_1_5', 'camion_3_5', 'motocicleta')),
  origin text not null default 'residentes' check (origin in (
    'residentes', 'importados', 'legalizados', 'fronterizos', 'antiguos', 'blindados', 'clasicos',
    'extranjeros')),
  use text check (char_length(use) <= 60),
  circulation_state text check (char_length(circulation_state) <= 60),
  gnp_catalog_key text check (char_length(gnp_catalog_key) <= 40),
  insured boolean not null default true,
  extra jsonb not null default '{}'::jsonb,
  source jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (agent_id, id),
  foreign key (agent_id, contact_id) references public.contacts (agent_id, id) on delete set null (contact_id)
);
create index vehicles_contact_idx on public.vehicles (agent_id, contact_id);

-- 3. Policies ------------------------------------------------------------------------------------------
create table public.policies (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents (id) on delete cascade,
  vehicle_id uuid,
  insurer text not null check (char_length(insurer) between 1 and 60),
  policy_number text check (char_length(policy_number) <= 60),
  previous_policy_number text check (char_length(previous_policy_number) <= 60),
  renewal_policy_number text check (char_length(renewal_policy_number) <= 60),
  issued_on date,
  start_on date,
  end_on date,
  new_or_renewal text check (char_length(new_or_renewal) <= 40),
  business_name text check (char_length(business_name) <= 120),
  product text check (char_length(product) <= 120),
  package text check (char_length(package) <= 120),
  indemnity_type text check (char_length(indemnity_type) <= 60),
  payment_channel text check (char_length(payment_channel) <= 60),
  payment_frequency text check (char_length(payment_frequency) <= 40),
  payments_count smallint check (payments_count between 0 and 120),
  net_premium numeric(12, 2),
  policy_fee numeric(12, 2),
  installment_surcharge numeric(12, 2),
  tax numeric(12, 2),
  total_premium numeric(12, 2),
  commission numeric(12, 2),
  commission_paid text check (char_length(commission_paid) <= 60),
  payment_status text check (char_length(payment_status) <= 60),
  payment_date date,
  receipts jsonb not null default '[]'::jsonb,
  coverages jsonb not null default '[]'::jsonb,
  discounts text[] not null default '{}',
  special_authorization boolean,
  agent_info jsonb not null default '{}'::jsonb,
  beneficiary_clause text check (char_length(beneficiary_clause) <= 2000),
  cancel_ot text check (char_length(cancel_ot) <= 200),
  cancel_date date,
  cancelled boolean not null default false,
  observations text check (char_length(observations) <= 2000),
  review_notes text[] not null default '{}',
  extra jsonb not null default '{}'::jsonb,
  source jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (agent_id, id),
  foreign key (agent_id, vehicle_id) references public.vehicles (agent_id, id) on delete set null (vehicle_id)
);
create index policies_vehicle_idx on public.policies (agent_id, vehicle_id);
create index policies_end_idx on public.policies (agent_id, end_on);

create table public.policy_people (
  agent_id uuid not null,
  policy_id uuid not null,
  contact_id uuid not null,
  role text not null check (role in ('contratante', 'conductor', 'asegurado', 'beneficiario')),
  primary key (policy_id, contact_id, role),
  foreign key (agent_id, policy_id) references public.policies (agent_id, id) on delete cascade,
  foreign key (agent_id, contact_id) references public.contacts (agent_id, id) on delete cascade
);
create index policy_people_contact_idx on public.policy_people (agent_id, contact_id);

-- 4. What César chooses in GNP, as defaults for every new policy ---------------------------------------
create table public.agent_gnp_settings (
  agent_id uuid primary key references public.agents (id) on delete cascade,
  business_name text check (char_length(business_name) <= 120),
  payment_channel text not null default 'Intermediario' check (char_length(payment_channel) <= 60),
  discounts text[] not null default '{}',
  special_authorization boolean not null default false,
  agent_cua text check (char_length(agent_cua) <= 20),
  agent_contract text check (char_length(agent_contract) <= 20),
  agent_folio text check (char_length(agent_folio) <= 40),
  agent_da text check (char_length(agent_da) <= 20),
  distribution_pct numeric(5, 2) check (distribution_pct between 0 and 100),
  commission_cession_pct numeric(5, 2) check (commission_cession_pct between 0 and 100),
  updated_at timestamptz not null default now()
);

-- 5. History of edits ----------------------------------------------------------------------------------
create table public.field_changes (
  id bigint generated always as identity primary key,
  agent_id uuid not null references public.agents (id) on delete cascade,
  entity text not null check (entity in ('contact', 'vehicle', 'policy')),
  entity_id uuid not null,
  field text not null,
  old_value jsonb,
  new_value jsonb,
  changed_by uuid,
  changed_at timestamptz not null default now()
);
create index field_changes_entity_idx on public.field_changes (agent_id, entity, entity_id, changed_at desc);

-- Imports that wrote these tables, for verify and rollback. Server only.
create table public.import_batches (
  batch text primary key,
  agent_id uuid not null references public.agents (id) on delete cascade,
  kind text not null,
  -- The contacts import whose clients this batch completed (their data._import.batch).
  source_batch text,
  counts jsonb not null default '{}'::jsonb,
  removed_contacts jsonb not null default '[]'::jsonb,
  -- RFC and review notes of each completed contact before the import, to put them back on rollback.
  previous jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 6. Triggers ------------------------------------------------------------------------------------------
create trigger vehicles_touch before update on public.vehicles
  for each row execute function public.touch_updated_at();
create trigger policies_touch before update on public.policies
  for each row execute function public.touch_updated_at();
create trigger agent_gnp_settings_touch before update on public.agent_gnp_settings
  for each row execute function public.touch_updated_at();

-- One field_changes row per changed column. Arguments: the entity, then the watched columns (none = all
-- but the bookkeeping ones). The actor is app.actor (set by a server path acting for someone, like an
-- admin) or the signed-in user. app.skip_audit = 'on' is for imports, which keep their own record.
create function public.audit_changes() returns trigger
  language plpgsql security definer set search_path = ''
as $$
declare
  k text;
  o jsonb;
  n jsonb := to_jsonb(new);
  watched text[] := tg_argv[1:];
  actor uuid := coalesce(nullif(current_setting('app.actor', true), '')::uuid, auth.uid());
begin
  if coalesce(current_setting('app.skip_audit', true), '') = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    insert into public.field_changes (agent_id, entity, entity_id, field, new_value, changed_by)
    values (new.agent_id, tg_argv[0], new.id, '(alta)', n, actor);
    return new;
  end if;
  o := to_jsonb(old);
  for k in select jsonb_object_keys(n) loop
    continue when k in ('id', 'agent_id', 'created_at', 'updated_at', 'search_text', 'last_message_at',
      'last_contact_at', 'insurers');
    continue when cardinality(watched) > 0 and not (k = any (watched));
    if o -> k is distinct from n -> k then
      insert into public.field_changes (agent_id, entity, entity_id, field, old_value, new_value, changed_by)
      values (new.agent_id, tg_argv[0], new.id, k, o -> k, n -> k, actor);
    end if;
  end loop;
  return new;
end $$;
revoke execute on function public.audit_changes() from public, anon, authenticated;

create trigger contacts_audit after update on public.contacts
  for each row execute function public.audit_changes('contact',
    'name', 'rfc', 'group_main_id', 'first_names', 'last_name_1', 'last_name_2', 'person_type',
    'birth_date', 'gender', 'nationality', 'birth_country', 'email', 'phone', 'phone_type',
    'address_type', 'street', 'ext_number', 'int_number', 'postal_code', 'colony', 'municipality',
    'state', 'country', 'business_name', 'incorporation_date', 'mercantile_folio', 'pep', 'pep_agency',
    'pep_role', 'fiscal_regime', 'fiscal_name', 'fiscal_address_same', 'fiscal_address', 'extra');
create trigger vehicles_audit after insert or update on public.vehicles
  for each row execute function public.audit_changes('vehicle');
create trigger policies_audit after insert or update on public.policies
  for each row execute function public.audit_changes('policy');

-- contacts.insurers (the list filter) follows the policies where the person is contratante. Same
-- spelling as the importer: QUALITAS is shown as Quálitas.
create function public.refresh_contact_insurers(p_contact uuid) returns void
  language sql security definer set search_path = ''
as $$
  update public.contacts c
  set insurers = coalesce((
    select array_agg(distinct p.insurer collate "C" order by p.insurer collate "C")
    from public.policy_people pp
    join public.policies p on p.id = pp.policy_id
    where pp.contact_id = c.id and pp.role = 'contratante'
  ), '{}')
  where c.id = p_contact
    and c.insurers is distinct from coalesce((
      select array_agg(distinct p.insurer collate "C" order by p.insurer collate "C")
      from public.policy_people pp
      join public.policies p on p.id = pp.policy_id
      where pp.contact_id = c.id and pp.role = 'contratante'
    ), '{}')
$$;
revoke execute on function public.refresh_contact_insurers(uuid) from public, anon, authenticated;

create function public.policy_people_insurers() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  -- Imports and their rollback leave contacts.insurers as the contacts importer set it.
  if coalesce(current_setting('app.skip_audit', true), '') = 'on' then return null; end if;
  if tg_op in ('INSERT', 'UPDATE') then perform public.refresh_contact_insurers(new.contact_id); end if;
  if tg_op in ('DELETE', 'UPDATE') then perform public.refresh_contact_insurers(old.contact_id); end if;
  return null;
end $$;
revoke execute on function public.policy_people_insurers() from public, anon, authenticated;
create trigger policy_people_insurers after insert or update or delete on public.policy_people
  for each row execute function public.policy_people_insurers();

create function public.policy_insurer_changed() returns trigger
  language plpgsql security definer set search_path = ''
as $$
declare r record;
begin
  for r in select contact_id from public.policy_people where policy_id = new.id and role = 'contratante' loop
    perform public.refresh_contact_insurers(r.contact_id);
  end loop;
  return null;
end $$;
revoke execute on function public.policy_insurer_changed() from public, anon, authenticated;
create trigger policies_insurer_changed after update of insurer on public.policies
  for each row execute function public.policy_insurer_changed();

-- 7. Access --------------------------------------------------------------------------------------------
alter table public.vehicles enable row level security;
alter table public.policies enable row level security;
alter table public.policy_people enable row level security;
alter table public.agent_gnp_settings enable row level security;
alter table public.field_changes enable row level security;
alter table public.import_batches enable row level security;

create policy "own vehicles" on public.vehicles for all to authenticated
  using (agent_id = (select auth.uid())) with check (agent_id = (select auth.uid()));
create policy "own policies" on public.policies for all to authenticated
  using (agent_id = (select auth.uid())) with check (agent_id = (select auth.uid()));
create policy "own policy people" on public.policy_people for all to authenticated
  using (agent_id = (select auth.uid())) with check (agent_id = (select auth.uid()));
create policy "own gnp settings" on public.agent_gnp_settings for all to authenticated
  using (agent_id = (select auth.uid())) with check (agent_id = (select auth.uid()));
create policy "own field changes" on public.field_changes for select to authenticated
  using (agent_id = (select auth.uid()));

-- Nothing is deleted from the portal; only people links can be removed (a role taken back).
revoke all on public.vehicles, public.policies, public.policy_people, public.agent_gnp_settings,
  public.field_changes, public.import_batches from anon, authenticated;
grant select, insert, update on public.vehicles, public.policies, public.agent_gnp_settings to authenticated;
grant select, insert, delete on public.policy_people to authenticated;
grant select on public.field_changes to authenticated;

-- 8. Import of an agent's Excel into these tables ------------------------------------------------------
-- The payload is built by src/lib/excel-import/portfolio.ts. One call is one transaction: everything goes
-- in, or nothing does. Imported contacts keep updated_at = created_at (nobody edited them), so the contacts
-- importer can still roll back; the import itself is recorded in import_batches, not in field_changes.
-- p_dry_run does the whole import and then raises 'DRY RUN OK <counts>', so the transaction is undone
-- and production is rehearsed without writing anything.
create function public.import_portfolio(p_agent uuid, p_payload jsonb, p_dry_run boolean default true)
  returns jsonb
  language plpgsql security definer set search_path = ''
as $$
declare
  v_batch text := p_payload ->> 'batch';
  ids jsonb := '{}'::jsonb;      -- import key or ref -> contact id
  cars jsonb := '{}'::jsonb;     -- vehicle ref -> vehicle id
  v_source text := p_payload ->> 'contacts_batch';
  p jsonb;
  pr jsonb;
  v_key text;
  v_row jsonb;
  v_id uuid;
  v_removed jsonb := '[]'::jsonb;
  v_prev jsonb := '{}'::jsonb;
  n_people int := 0;
  n_new int := 0;
  n_groups int := 0;
  n_vehicles int := 0;
  n_policies int := 0;
  n_links int := 0;
begin
  if v_batch is null or v_batch = '' then raise exception 'payload without batch'; end if;
  if v_source is null or v_source = '' then raise exception 'payload without contacts_batch'; end if;
  if exists (select 1 from public.import_batches where batch = v_batch) then
    raise exception 'batch % already imported', v_batch;
  end if;
  perform set_config('app.skip_audit', 'on', true);
  alter table public.contacts disable trigger contacts_touch;

  -- Existing imported contacts, found by their import key, get the person columns, the RFC chosen with
  -- the current rules (the one with homoclave wins) and their current review notes.
  for p in select * from jsonb_array_elements(p_payload -> 'people') loop
    select v_prev || jsonb_build_object(p ->> 'key',
      jsonb_build_object('rfc', c.rfc, 'review', c.data -> '⚠ Revisar'))
    into v_prev
    from public.contacts c
    where c.agent_id = p_agent and c.data -> '_import' ->> 'batch' = v_source
      and c.data -> '_import' ->> 'key' = p ->> 'key';
    update public.contacts c set
      rfc = r.rfc,
      data = case when p ->> 'review' is null then c.data - '⚠ Revisar'
        else jsonb_set(c.data, array['⚠ Revisar'], to_jsonb(p ->> 'review')) end,
      first_names = r.first_names, last_name_1 = r.last_name_1, last_name_2 = r.last_name_2,
      person_type = r.person_type, birth_date = r.birth_date, nationality = r.nationality,
      email = r.email, phone = r.phone, street = r.street, postal_code = r.postal_code,
      colony = r.colony, municipality = r.municipality, state = r.state,
      extra = coalesce(r.extra, '{}'::jsonb)
    from jsonb_populate_record(null::public.contacts, p -> 'fields') r
    where c.agent_id = p_agent and c.data -> '_import' ->> 'batch' = v_source
      and c.data -> '_import' ->> 'key' = p ->> 'key'
    returning c.id into v_id;
    if v_id is null then raise exception 'contact % not found', p ->> 'key'; end if;
    ids := ids || jsonb_build_object(p ->> 'key', v_id);
    n_people := n_people + 1;
    v_id := null;
  end loop;

  -- People named in a row who were not clients yet.
  for p in select * from jsonb_array_elements(p_payload -> 'new_people') loop
    insert into public.contacts (agent_id, name, data, extra)
    values (p_agent, p ->> 'name',
      jsonb_build_object('_import', jsonb_build_object('batch', v_batch, 'key', p ->> 'ref')),
      coalesce(p -> 'extra', '{}'::jsonb))
    returning id into v_id;
    ids := ids || jsonb_build_object(p ->> 'ref', v_id);
    n_new := n_new + 1;
  end loop;

  -- Groups: members point to their main person.
  for p in select * from jsonb_array_elements(p_payload -> 'groups') loop
    if ids ->> (p ->> 'main') is null or ids ->> (p ->> 'member') is null then
      raise exception 'group % -> % names an unknown person', p ->> 'member', p ->> 'main';
    end if;
    update public.contacts set group_main_id = (ids ->> (p ->> 'main'))::uuid
    where agent_id = p_agent and id = (ids ->> (p ->> 'member'))::uuid;
    n_groups := n_groups + 1;
  end loop;

  -- Rows that are not a person (no name): their contact goes away, kept whole in import_batches.
  for v_key in select jsonb_array_elements_text(p_payload -> 'drop_contacts') loop
    delete from public.contacts c
    where c.agent_id = p_agent and c.data -> '_import' ->> 'batch' = v_source
      and c.data -> '_import' ->> 'key' = v_key
      and c.created_at = c.updated_at
      and not exists (select 1 from public.messages m where m.contact_id = c.id)
    returning to_jsonb(c.*) into v_row;
    if v_row is null then raise exception 'contact % is not untouched or not found', v_key; end if;
    v_removed := v_removed || jsonb_build_array(v_row);
    v_row := null;
  end loop;

  for p in select * from jsonb_array_elements(p_payload -> 'vehicles') loop
    insert into public.vehicles (agent_id, contact_id, vin, plates, engine_number, brand, description,
      model_year, origin, use, circulation_state, extra, source)
    select p_agent, (ids ->> (p ->> 'owner'))::uuid, r.vin, r.plates, r.engine_number, r.brand,
      r.description, r.model_year, coalesce(r.origin, 'residentes'), r.use, r.circulation_state,
      coalesce(r.extra, '{}'::jsonb), jsonb_build_object('batch', v_batch, 'ref', p ->> 'ref')
    from jsonb_populate_record(null::public.vehicles, p -> 'fields') r
    returning id into v_id;
    cars := cars || jsonb_build_object(p ->> 'ref', v_id);
    n_vehicles := n_vehicles + 1;
  end loop;

  for p in select * from jsonb_array_elements(p_payload -> 'policies') loop
    if cars ->> (p ->> 'vehicle') is null then
      raise exception 'policy % names an unknown vehicle', p ->> 'ref';
    end if;
    insert into public.policies (agent_id, vehicle_id, insurer, policy_number, previous_policy_number,
      renewal_policy_number, issued_on, start_on, end_on, new_or_renewal, product, package,
      payment_frequency, payments_count, net_premium, policy_fee, installment_surcharge, tax,
      total_premium, commission, commission_paid, payment_status, payment_date, receipts, agent_info,
      cancel_ot, cancel_date, observations, review_notes, extra, source)
    select p_agent, (cars ->> (p ->> 'vehicle'))::uuid, r.insurer, r.policy_number,
      r.previous_policy_number, r.renewal_policy_number, r.issued_on, r.start_on, r.end_on,
      r.new_or_renewal, r.product, r.package, r.payment_frequency, r.payments_count, r.net_premium,
      r.policy_fee, r.installment_surcharge, r.tax, r.total_premium, r.commission, r.commission_paid,
      r.payment_status, r.payment_date, coalesce(r.receipts, '[]'::jsonb),
      coalesce(r.agent_info, '{}'::jsonb), r.cancel_ot, r.cancel_date, r.observations,
      coalesce(r.review_notes, '{}'), coalesce(r.extra, '{}'::jsonb),
      (p -> 'fields' -> 'source') || jsonb_build_object('batch', v_batch, 'ref', p ->> 'ref')
    from jsonb_populate_record(null::public.policies, p -> 'fields') r
    returning id into v_id;
    for pr in select * from jsonb_array_elements(p -> 'people') loop
      insert into public.policy_people (agent_id, policy_id, contact_id, role)
      values (p_agent, v_id, (ids ->> (pr ->> 'person'))::uuid, pr ->> 'role');
      n_links := n_links + 1;
    end loop;
    n_policies := n_policies + 1;
  end loop;

  alter table public.contacts enable trigger contacts_touch;
  insert into public.import_batches (batch, agent_id, kind, source_batch, counts, removed_contacts, previous)
  values (v_batch, p_agent, 'portfolio', v_source, jsonb_build_object('people', n_people, 'new_people', n_new,
    'groups', n_groups, 'removed_contacts', jsonb_array_length(v_removed), 'vehicles', n_vehicles,
    'policies', n_policies, 'policy_people', n_links), v_removed, v_prev);
  if p_dry_run then
    raise exception 'DRY RUN OK %', (select counts from public.import_batches where batch = v_batch);
  end if;
  return (select counts from public.import_batches where batch = v_batch);
end $$;
revoke execute on function public.import_portfolio(uuid, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.import_portfolio(uuid, jsonb, boolean) to service_role;

-- Undo one portfolio import, only while nobody has edited what it wrote (no field_changes rows).
create function public.rollback_portfolio(p_agent uuid, p_batch text) returns jsonb
  language plpgsql security definer set search_path = ''
as $$
declare
  b public.import_batches;
  n_policies int;
  n_vehicles int;
  n_new int;
begin
  select * into b from public.import_batches where batch = p_batch and agent_id = p_agent and kind = 'portfolio';
  if not found then raise exception 'batch % not found', p_batch; end if;
  if exists (
    select 1 from public.field_changes f
    where f.agent_id = p_agent and (
      f.entity_id in (select id from public.policies where agent_id = p_agent and source ->> 'batch' = p_batch)
      or f.entity_id in (select id from public.vehicles where agent_id = p_agent and source ->> 'batch' = p_batch)
      or f.entity_id in (select id from public.contacts where agent_id = p_agent and data -> '_import' ->> 'batch' = p_batch)
      or (f.changed_at >= b.created_at and f.entity_id in (
        select id from public.contacts where agent_id = p_agent and data -> '_import' ->> 'batch' = b.source_batch))
    )
  ) then
    raise exception 'batch % was edited after the import; nothing undone', p_batch;
  end if;
  perform set_config('app.skip_audit', 'on', true);
  alter table public.contacts disable trigger contacts_touch;

  delete from public.policies where agent_id = p_agent and source ->> 'batch' = p_batch;
  get diagnostics n_policies = row_count;
  delete from public.vehicles where agent_id = p_agent and source ->> 'batch' = p_batch;
  get diagnostics n_vehicles = row_count;
  update public.contacts set group_main_id = null
  where agent_id = p_agent and group_main_id in (
    select id from public.contacts where agent_id = p_agent and data -> '_import' ->> 'batch' = p_batch);
  delete from public.contacts where agent_id = p_agent and data -> '_import' ->> 'batch' = p_batch;
  get diagnostics n_new = row_count;
  update public.contacts c set group_main_id = null, first_names = null, last_name_1 = null,
    last_name_2 = null, person_type = null, birth_date = null, nationality = null, email = null,
    phone = null, street = null, postal_code = null, colony = null, municipality = null, state = null,
    extra = '{}'::jsonb,
    rfc = case when b.previous ? (c.data -> '_import' ->> 'key')
      then b.previous -> (c.data -> '_import' ->> 'key') ->> 'rfc' else c.rfc end,
    data = case
      when not (b.previous ? (c.data -> '_import' ->> 'key')) then c.data
      when b.previous -> (c.data -> '_import' ->> 'key') -> 'review' = 'null'::jsonb then c.data - '⚠ Revisar'
      else jsonb_set(c.data, array['⚠ Revisar'], b.previous -> (c.data -> '_import' ->> 'key') -> 'review')
    end
  where c.agent_id = p_agent and c.data -> '_import' ->> 'batch' = b.source_batch;
  -- Put back the rows the import took out, as they were (search_text is generated, so it is left out).
  execute format(
    'insert into public.contacts (%1$s) select %1$s from jsonb_populate_recordset(null::public.contacts, $1)',
    (select string_agg(quote_ident(attname), ', ' order by attnum) from pg_catalog.pg_attribute
     where attrelid = 'public.contacts'::regclass and attnum > 0 and not attisdropped and attgenerated = ''))
  using b.removed_contacts;

  alter table public.contacts enable trigger contacts_touch;
  delete from public.import_batches where batch = p_batch;
  return jsonb_build_object('policies', n_policies, 'vehicles', n_vehicles, 'new_people', n_new,
    'restored_contacts', jsonb_array_length(b.removed_contacts));
end $$;
revoke execute on function public.rollback_portfolio(uuid, text) from public, anon, authenticated;
grant execute on function public.rollback_portfolio(uuid, text) to service_role;
