-- Documents in the CRM (owner, 2026-12-12): César keeps the originals the customer sends him (INE,
-- comprobante de domicilio, tarjeta de circulación or factura, póliza) in the client's record, for a new
-- client and for an existing one. The vehicle document can register a car before its policy, and on an
-- existing client the values César chose in the review replace the stored ones.
--
-- 1. vehicles.version: the version printed on the tarjeta or factura.
-- 2. A private bucket and client_documents: one row per stored original. Only the service role reads or
--    writes either; the portal hands out short signed links.
-- 3. portfolio_create_client also updates the existing person, cars and policies César reviewed (with an
--    updated_at check) and records the documents in the same transaction.

alter table public.vehicles add column version text;

create or replace function public.portfolio_editable(p_entity text)
 returns text[]
 language sql
 immutable
 set search_path to ''
as $function$
  select case p_entity
    when 'contact' then array['rfc', 'curp', 'first_names', 'last_name_1', 'last_name_2', 'person_type',
      'birth_date', 'gender', 'nationality', 'birth_country', 'email', 'phone', 'phone_type',
      'address_type', 'street', 'ext_number', 'int_number', 'postal_code', 'colony', 'municipality',
      'state', 'country', 'business_name', 'incorporation_date', 'mercantile_folio', 'pep', 'pep_agency',
      'pep_role', 'fiscal_regime', 'fiscal_name', 'fiscal_address_same',
      'business', 'occupation', 'notes',
      'name', 'relationship', 'age', 'drives', 'other_insurance', 'other_insurer', 'direct_contact',
      'income_range', 'conditions', 'conditions_status', 'medical_service', 'medical_service_other',
      'retirement', 'retirement_other', 'economic_dependent', 'marital_status']
    when 'vehicle' then array['vin', 'plates', 'engine_number', 'brand', 'sub_brand', 'version', 'description',
      'model_year', 'vehicle_type', 'origin', 'use', 'circulation_state', 'gnp_catalog_key', 'insured']
    when 'policy' then array['line', 'insurer', 'policy_number', 'previous_policy_number', 'issued_on',
      'start_on', 'end_on', 'new_or_renewal', 'business_name', 'product', 'package', 'indemnity_type',
      'payment_channel', 'payment_frequency', 'payments_count', 'net_premium', 'policy_fee',
      'installment_surcharge', 'tax', 'total_premium', 'commission', 'commission_paid', 'payment_status',
      'payment_date', 'special_authorization', 'beneficiary_clause', 'cancelled', 'observations']
  end
$function$;

-- Private: no storage policies, so only the service role (server actions) can sign links.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('client-documents', 'client-documents', false, 20971520,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'])
on conflict (id) do nothing;

create table public.client_documents (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  vehicle_id uuid references public.vehicles (id) on delete set null,
  policy_id uuid references public.policies (id) on delete set null,
  kind text not null check (kind in ('ine', 'domicilio', 'tarjeta', 'factura', 'poliza')),
  -- "<agent id>/<uuid>.<ext>" inside the client-documents bucket.
  storage_path text not null unique check (storage_path like agent_id::text || '/%'),
  file_name text not null check (length(file_name) between 1 and 200),
  mime_type text not null,
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 20971520),
  created_by uuid,
  created_at timestamptz not null default now()
);
create index client_documents_contact_idx on public.client_documents (agent_id, contact_id, created_at desc);
alter table public.client_documents enable row level security;
create policy "own client documents" on public.client_documents for select to authenticated
  using (agent_id = auth.uid());
revoke all on public.client_documents from public, anon, authenticated;
grant select on public.client_documents to authenticated;
grant all on public.client_documents to service_role;

drop function public.portfolio_create_client(uuid, uuid, jsonb);

-- p_input: {
--   existing_contact?: uuid, expected_contact_updated_at?: timestamptz,
--   person: {...},
--   vehicles: [{..., existing_vehicle?: uuid, expected_updated_at?}],
--   policies: [{..., existing_policy?: uuid, expected_updated_at?, vehicle_index?}],
--   document_vehicle_index?: int, document_policy_index?: int,
--   documents: [{kind, path, name, mime, size}]
-- }
-- A new person needs a name and a phone. On an existing person, car or policy, every field sent replaces
-- the stored one (César chose it in the review) and fields not sent stay; the phone only fills an empty
-- one. A record that changed since the review raises 40001. The tarjeta/factura documents attach to the
-- car at document_vehicle_index and the póliza to the policy at document_policy_index. Any error rolls
-- the whole call back.
create function public.portfolio_create_client(p_agent uuid, p_actor uuid, p_input jsonb) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare
  v_contact uuid := (p_input ->> 'existing_contact')::uuid;
  person jsonb := coalesce(p_input -> 'person', '{}');
  c public.contacts;
  cur public.contacts;
  v public.vehicles;
  p public.policies;
  item jsonb;
  cars uuid[] := '{}';
  saved_policies uuid[] := '{}';
  v_car uuid;
  v_policy uuid;
  v_expected timestamptz;
  v_named boolean;
  v_doc_car uuid;
  v_doc_policy uuid;
begin
  perform set_config('app.actor', p_actor::text, true);
  if jsonb_array_length(coalesce(p_input -> 'vehicles', '[]')) > 3
    or jsonb_array_length(coalesce(p_input -> 'policies', '[]')) > 5
    or jsonb_array_length(coalesce(p_input -> 'documents', '[]')) > 20 then
    raise exception 'too many records' using errcode = '22023';
  end if;
  c := jsonb_populate_record(null::public.contacts, person);
  if v_contact is null then
    if nullif(trim(c.phone), '') is null then raise exception 'a new client needs a phone' using errcode = '22023'; end if;
    if nullif(trim(concat_ws(' ', c.first_names, c.last_name_1, c.last_name_2)), '') is null then
      raise exception 'a new client needs a name' using errcode = '22023';
    end if;
    insert into public.contacts (agent_id, name, first_names, last_name_1, last_name_2, person_type, rfc, curp,
      phone, email, birth_date, gender, street, ext_number, int_number, colony, postal_code, municipality,
      state, country, direct_contact)
    values (p_agent, concat_ws(' ', c.first_names, c.last_name_1, c.last_name_2), c.first_names,
      c.last_name_1, c.last_name_2, 'fisica', c.rfc, c.curp, c.phone, c.email, c.birth_date, c.gender,
      c.street, c.ext_number, c.int_number, c.colony, c.postal_code, c.municipality, c.state, c.country, true)
    returning id into v_contact;
  else
    select * into cur from public.contacts where id = v_contact and agent_id = p_agent for update;
    if not found then raise exception 'contact not found'; end if;
    v_expected := (p_input ->> 'expected_contact_updated_at')::timestamptz;
    if (person - 'phone') <> '{}' and v_expected is not null and cur.updated_at <> v_expected then
      raise exception 'contact changed since the review' using errcode = '40001';
    end if;
    v_named := cur.person_type is distinct from 'moral'
      and (person ? 'first_names' or person ? 'last_name_1' or person ? 'last_name_2');
    if person <> '{}' then
      update public.contacts set
        first_names = case when v_named and person ? 'first_names' then c.first_names else cur.first_names end,
        last_name_1 = case when v_named and person ? 'last_name_1' then c.last_name_1 else cur.last_name_1 end,
        last_name_2 = case when v_named and person ? 'last_name_2' then c.last_name_2 else cur.last_name_2 end,
        name = case when v_named then coalesce(nullif(concat_ws(' ',
            nullif(btrim(case when person ? 'first_names' then c.first_names else cur.first_names end), ''),
            nullif(btrim(case when person ? 'last_name_1' then c.last_name_1 else cur.last_name_1 end), ''),
            nullif(btrim(case when person ? 'last_name_2' then c.last_name_2 else cur.last_name_2 end), '')), ''), cur.name)
          else cur.name end,
        rfc = case when person ? 'rfc' then c.rfc else cur.rfc end,
        curp = case when person ? 'curp' then c.curp else cur.curp end,
        phone = coalesce(cur.phone, c.phone),
        email = case when person ? 'email' then c.email else cur.email end,
        birth_date = case when person ? 'birth_date' then c.birth_date else cur.birth_date end,
        gender = case when person ? 'gender' then c.gender else cur.gender end,
        street = case when person ? 'street' then c.street else cur.street end,
        ext_number = case when person ? 'ext_number' then c.ext_number else cur.ext_number end,
        int_number = case when person ? 'int_number' then c.int_number else cur.int_number end,
        colony = case when person ? 'colony' then c.colony else cur.colony end,
        postal_code = case when person ? 'postal_code' then c.postal_code else cur.postal_code end,
        municipality = case when person ? 'municipality' then c.municipality else cur.municipality end,
        state = case when person ? 'state' then c.state else cur.state end,
        country = case when person ? 'country' then c.country else cur.country end
      where id = v_contact;
    end if;
  end if;

  for item in select * from jsonb_array_elements(coalesce(p_input -> 'vehicles', '[]')) loop
    v := jsonb_populate_record(null::public.vehicles, item);
    v_car := (item ->> 'existing_vehicle')::uuid;
    if v_car is null then
      insert into public.vehicles (agent_id, contact_id, vin, plates, engine_number, brand, sub_brand, version,
        description, model_year, vehicle_type, origin, use, circulation_state)
      values (p_agent, v_contact, v.vin, v.plates, v.engine_number, v.brand, v.sub_brand, v.version,
        v.description, v.model_year, v.vehicle_type, coalesce(v.origin, 'residentes'), v.use, v.circulation_state)
      returning id into v_car;
    else
      v_expected := (item ->> 'expected_updated_at')::timestamptz;
      if (item - 'existing_vehicle' - 'expected_updated_at') = '{}' then
        if not exists (
          select 1 from public.vehicles t
          where t.id = v_car and t.agent_id = p_agent
            and (t.contact_id = v_contact
              or exists (select 1 from public.contacts m where m.id = t.contact_id and m.agent_id = p_agent and m.group_main_id = v_contact))
            and (v_expected is null or t.updated_at = v_expected)
        ) then
          if exists (
            select 1 from public.vehicles t
            where t.id = v_car and t.agent_id = p_agent
              and (t.contact_id = v_contact
                or exists (select 1 from public.contacts m where m.id = t.contact_id and m.agent_id = p_agent and m.group_main_id = v_contact))
          ) then
            raise exception 'vehicle changed since the review' using errcode = '40001';
          end if;
          raise exception 'vehicle not found' using errcode = 'P0002';
        end if;
      else
        update public.vehicles t set
          vin = case when item ? 'vin' then v.vin else t.vin end,
          plates = case when item ? 'plates' then v.plates else t.plates end,
          engine_number = case when item ? 'engine_number' then v.engine_number else t.engine_number end,
          brand = case when item ? 'brand' then v.brand else t.brand end,
          version = case when item ? 'version' then v.version else t.version end,
          description = case when item ? 'description' then v.description else t.description end,
          model_year = case when item ? 'model_year' then v.model_year else t.model_year end
        where t.id = v_car and t.agent_id = p_agent
          and (t.contact_id = v_contact
            or exists (select 1 from public.contacts m where m.id = t.contact_id and m.agent_id = p_agent and m.group_main_id = v_contact))
          and (v_expected is null or t.updated_at = v_expected);
        if not found then
          if exists (
            select 1 from public.vehicles t
            where t.id = v_car and t.agent_id = p_agent
              and (t.contact_id = v_contact
                or exists (select 1 from public.contacts m where m.id = t.contact_id and m.agent_id = p_agent and m.group_main_id = v_contact))
          ) then
            raise exception 'vehicle changed since the review' using errcode = '40001';
          end if;
          raise exception 'vehicle not found' using errcode = 'P0002';
        end if;
      end if;
    end if;
    cars := cars || v_car;
  end loop;

  for item in select * from jsonb_array_elements(coalesce(p_input -> 'policies', '[]')) loop
    p := jsonb_populate_record(null::public.policies, item);
    if nullif(trim(p.insurer), '') is null then raise exception 'a policy needs its insurer' using errcode = '22023'; end if;
    v_car := null;
    if item ? 'vehicle_index' and item ->> 'vehicle_index' is not null then
      v_car := cars[(item ->> 'vehicle_index')::int + 1];
      if v_car is null then raise exception 'policy names an unknown car' using errcode = '22023'; end if;
    end if;
    v_policy := (item ->> 'existing_policy')::uuid;
    if v_policy is null then
      insert into public.policies (agent_id, vehicle_id, line, insurer, policy_number, start_on, end_on,
        package, payment_frequency, total_premium)
      values (p_agent, v_car, p.line, trim(p.insurer), p.policy_number, p.start_on, p.end_on, p.package,
        p.payment_frequency, p.total_premium)
      returning id into v_policy;
      insert into public.policy_people (agent_id, policy_id, contact_id, role)
      values (p_agent, v_policy, v_contact, 'contratante');
    else
      if not exists (select 1 from public.policy_people pp where pp.policy_id = v_policy
          and pp.contact_id = v_contact and pp.agent_id = p_agent and pp.role = 'contratante') then
        raise exception 'policy not found' using errcode = 'P0002';
      end if;
      v_expected := (item ->> 'expected_updated_at')::timestamptz;
      update public.policies t set
        vehicle_id = coalesce(v_car, t.vehicle_id),
        line = case when item ? 'line' then p.line else t.line end,
        insurer = trim(p.insurer),
        policy_number = case when item ? 'policy_number' then p.policy_number else t.policy_number end,
        start_on = case when item ? 'start_on' then p.start_on else t.start_on end,
        end_on = case when item ? 'end_on' then p.end_on else t.end_on end,
        package = case when item ? 'package' then p.package else t.package end,
        payment_frequency = case when item ? 'payment_frequency' then p.payment_frequency else t.payment_frequency end,
        total_premium = case when item ? 'total_premium' then p.total_premium else t.total_premium end
      where t.id = v_policy and t.agent_id = p_agent and (v_expected is null or t.updated_at = v_expected);
      if not found then raise exception 'policy changed since the review' using errcode = '40001'; end if;
    end if;
    saved_policies := saved_policies || v_policy;
  end loop;

  v_doc_car := cars[(p_input ->> 'document_vehicle_index')::int + 1];
  v_doc_policy := saved_policies[(p_input ->> 'document_policy_index')::int + 1];
  for item in select * from jsonb_array_elements(coalesce(p_input -> 'documents', '[]')) loop
    if coalesce(item ->> 'path', '') not like p_agent::text || '/%' then
      raise exception 'document outside the agent folder' using errcode = '22023';
    end if;
    insert into public.client_documents (agent_id, contact_id, vehicle_id, policy_id, kind, storage_path,
      file_name, mime_type, size_bytes, created_by)
    values (p_agent, v_contact,
      case when item ->> 'kind' in ('tarjeta', 'factura') then v_doc_car end,
      case when item ->> 'kind' = 'poliza' then v_doc_policy end,
      item ->> 'kind', item ->> 'path', left(item ->> 'name', 200), item ->> 'mime',
      (item ->> 'size')::int, p_actor);
  end loop;
  return v_contact;
end $$;

revoke execute on function public.portfolio_create_client(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.portfolio_create_client(uuid, uuid, jsonb) to service_role;
