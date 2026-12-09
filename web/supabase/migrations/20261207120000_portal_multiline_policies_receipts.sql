-- Additive multi-line policy support (Vida/GMM without vehicle) and GNP receipt CSV tracking.
-- Never modifies historical migrations or drops existing columns/constraints.

alter table public.policies
  add column line text
  check (line in ('autos', 'vida', 'gastos_medicos', 'hogar', 'danos', 'otro'));

alter table public.policy_receipts
  add column external_folio text check (char_length(trim(external_folio)) between 1 and 60),
  add column period_start date,
  add column period_end date,
  add column status text check (status in ('pendiente', 'rechazado', 'cancelado')),
  add column last_seen_batch text;

create unique index policy_receipts_external_folio_idx
  on public.policy_receipts (agent_id, external_folio)
  where external_folio is not null;

create or replace function public.portfolio_editable(p_entity text) returns text[]
  language sql immutable set search_path = ''
as $$
  select case p_entity
    when 'contact' then array['rfc', 'first_names', 'last_name_1', 'last_name_2', 'person_type',
      'birth_date', 'gender', 'nationality', 'birth_country', 'email', 'phone', 'phone_type',
      'address_type', 'street', 'ext_number', 'int_number', 'postal_code', 'colony', 'municipality',
      'state', 'country', 'business_name', 'incorporation_date', 'mercantile_folio', 'pep', 'pep_agency',
      'pep_role', 'fiscal_regime', 'fiscal_name', 'fiscal_address_same',
      'business', 'occupation', 'notes',
      'name', 'relationship', 'age', 'drives', 'other_insurance', 'other_insurer', 'direct_contact']
    when 'vehicle' then array['vin', 'plates', 'engine_number', 'brand', 'sub_brand', 'description',
      'model_year', 'vehicle_type', 'origin', 'use', 'circulation_state', 'gnp_catalog_key', 'insured']
    when 'quote' then array['vehicle_id', 'status', 'insurer', 'package', 'payment_frequency',
      'total_premium', 'start_on', 'notes']
    when 'policy' then array['line', 'insurer', 'policy_number', 'previous_policy_number', 'issued_on',
      'start_on', 'end_on', 'new_or_renewal', 'business_name', 'product', 'package', 'indemnity_type',
      'payment_channel', 'payment_frequency', 'payments_count', 'net_premium', 'policy_fee',
      'installment_surcharge', 'tax', 'total_premium', 'commission', 'commission_paid', 'payment_status',
      'payment_date', 'special_authorization', 'beneficiary_clause', 'cancelled', 'observations']
  end
$$;

create or replace function public.portfolio_add(p_agent uuid, p_actor uuid, p_kind text, p_fields jsonb,
  p_contact uuid, p_vehicle uuid) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_main uuid;
  c public.contacts;
  v public.vehicles;
  p public.policies;
begin
  perform set_config('app.actor', p_actor::text, true);
  if p_contact is not null and not exists (
    select 1 from public.contacts where id = p_contact and agent_id = p_agent) then
    raise exception 'contact not found';
  end if;
  if p_kind = 'person' then
    c := jsonb_populate_record(null::public.contacts, p_fields);
    select coalesce(group_main_id, id) into v_main from public.contacts where id = p_contact and agent_id = p_agent;
    insert into public.contacts (agent_id, name, first_names, last_name_1, last_name_2, rfc, phone, email,
      birth_date, gender, group_main_id, relationship, age, drives, other_insurance, other_insurer,
      direct_contact)
    values (p_agent, coalesce(nullif(trim(c.name), ''), concat_ws(' ', c.first_names, c.last_name_1, c.last_name_2)),
      c.first_names, c.last_name_1, c.last_name_2, c.rfc, c.phone, c.email, c.birth_date, c.gender, v_main,
      c.relationship, c.age, c.drives, c.other_insurance, c.other_insurer, coalesce(c.direct_contact, true))
    returning id into v_id;
  elsif p_kind = 'vehicle' then
    if p_contact is null then raise exception 'a car needs its person'; end if;
    v := jsonb_populate_record(null::public.vehicles, p_fields);
    insert into public.vehicles (agent_id, contact_id, vin, plates, engine_number, brand, sub_brand,
      description, model_year, vehicle_type, origin, use, circulation_state)
    values (p_agent, p_contact, v.vin, v.plates, v.engine_number, v.brand, v.sub_brand, v.description,
      v.model_year, v.vehicle_type, coalesce(v.origin, 'residentes'), v.use, v.circulation_state)
    returning id into v_id;
  elsif p_kind = 'policy' then
    if p_contact is null then
      raise exception 'a policy needs its person';
    end if;
    if p_vehicle is not null and not exists (
      select 1 from public.vehicles where id = p_vehicle and agent_id = p_agent) then
      raise exception 'vehicle not found';
    end if;
    p := jsonb_populate_record(null::public.policies, p_fields);
    insert into public.policies (agent_id, vehicle_id, line, insurer, policy_number, issued_on, start_on, end_on,
      product, package, indemnity_type, payment_frequency, payments_count, total_premium, business_name,
      payment_channel, discounts, special_authorization, observations)
    values (p_agent, p_vehicle, p.line, coalesce(nullif(trim(p.insurer), ''), 'GNP'), p.policy_number, p.issued_on,
      p.start_on, p.end_on, p.product, p.package, p.indemnity_type, p.payment_frequency, p.payments_count,
      p.total_premium, p.business_name, p.payment_channel,
      coalesce(p.discounts, '{}'), p.special_authorization, p.observations)
    returning id into v_id;
    insert into public.policy_people (agent_id, policy_id, contact_id, role)
    values (p_agent, v_id, p_contact, 'contratante');
  else
    raise exception 'unknown kind %', p_kind;
  end if;
  return v_id;
end $$;

create or replace function public.import_portfolio(p_agent uuid, p_payload jsonb, p_dry_run boolean default true)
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
  -- Bootstrap only: this importer snapshots RFC/review, not a pre-existing person profile.
  -- Lock the complete source batch because rollback restores that same set of rows.
  perform 1 from public.contacts where agent_id = p_agent and data -> '_import' ->> 'batch' = v_source
    order by id for update;
  if exists (select 1 from public.contacts where agent_id = p_agent
      and data -> '_import' ->> 'batch' = v_source and (
        group_main_id is not null or first_names is not null or last_name_1 is not null
        or last_name_2 is not null or person_type is not null or birth_date is not null
        or nationality is not null or email is not null or phone is not null or street is not null
        or postal_code is not null or colony is not null or municipality is not null or state is not null
        or extra is distinct from '{}'::jsonb)) then
    raise exception 'portfolio import requires an undeclared bootstrap profile' using errcode = '55000';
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
    if (p ->> 'vehicle') is not null and cars ->> (p ->> 'vehicle') is null then
      raise exception 'policy % names an unknown vehicle', p ->> 'ref';
    end if;
    insert into public.policies (agent_id, vehicle_id, line, insurer, policy_number, previous_policy_number,
      renewal_policy_number, issued_on, start_on, end_on, new_or_renewal, product, package,
      payment_frequency, payments_count, net_premium, policy_fee, installment_surcharge, tax,
      total_premium, commission, commission_paid, payment_status, payment_date, receipts, agent_info,
      cancel_ot, cancel_date, observations, review_notes, extra, source)
    select p_agent,
      case when (p ->> 'vehicle') is null then null else (cars ->> (p ->> 'vehicle'))::uuid end,
      r.line, r.insurer, r.policy_number,
      r.previous_policy_number, r.renewal_policy_number, r.issued_on, r.start_on, r.end_on,
      r.new_or_renewal, r.product, r.package, r.payment_frequency, r.payments_count, r.net_premium,
      r.policy_fee, r.installment_surcharge, r.tax, r.total_premium, r.commission, r.commission_paid,
      r.payment_status, r.payment_date, coalesce(r.receipts, '[]'::jsonb),
      coalesce(r.agent_info, '{}'::jsonb), r.cancel_ot, r.cancel_date, r.observations,
      coalesce(r.review_notes, '{}'), coalesce(r.extra, '{}'::jsonb),
      coalesce(p -> 'fields' -> 'source', '{}'::jsonb) || jsonb_build_object('batch', v_batch, 'ref', p ->> 'ref')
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
