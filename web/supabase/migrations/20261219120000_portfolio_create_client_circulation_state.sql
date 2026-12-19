-- Allow portfolio_create_client to also fill circulation_state when updating an existing vehicle
-- during document intake (new vehicles already insert circulation_state).
create or replace function crm_intake.portfolio_create_client(p_agent uuid, p_actor uuid, p_input jsonb) returns uuid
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
          model_year = case when item ? 'model_year' then v.model_year else t.model_year end,
          circulation_state = case when item ? 'circulation_state' then v.circulation_state else t.circulation_state end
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

revoke all on function crm_intake.portfolio_create_client(uuid, uuid, jsonb) from public, anon, authenticated, service_role;
