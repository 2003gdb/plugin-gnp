-- New client from the portal ("+ Nuevo cliente"): the agent confirms what the INE and the policy say and
-- saves the person, their cars and their policies in one transaction, or completes a client who already
-- exists without overwriting anything the agent already has. Additive only.

alter table public.contacts
  add column curp text check (curp ~ '^[A-Z]{4}[0-9]{6}[HMX][A-Z]{5}[0-9A-Z][0-9]$');

create or replace function public.portfolio_editable(p_entity text) returns text[]
  language sql immutable set search_path = ''
as $$
  select case p_entity
    when 'contact' then array['rfc', 'curp', 'first_names', 'last_name_1', 'last_name_2', 'person_type',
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

-- The audit trigger names its columns: recreate it with curp.
drop trigger contacts_audit on public.contacts;
create trigger contacts_audit after update on public.contacts
  for each row execute function public.audit_changes('contact',
    'name','rfc','curp','group_main_id','first_names','last_name_1','last_name_2','person_type','birth_date','gender',
    'nationality','birth_country','email','phone','phone_type','address_type','street','ext_number','int_number',
    'postal_code','colony','municipality','state','country','business_name','incorporation_date','mercantile_folio',
    'pep','pep_agency','pep_role','fiscal_regime','fiscal_name','fiscal_address_same','fiscal_address','extra',
    'business','occupation','relationship','age','drives','other_insurance','other_insurer','direct_contact');

-- p_input: {existing_contact?: uuid, person: {...}, vehicles: [{...}], policies: [{..., vehicle_index?}]}.
-- A new person needs a name and a phone. An existing person only gets the columns that are still empty;
-- their name is never touched. Any error rolls the whole call back.
create function public.portfolio_create_client(p_agent uuid, p_actor uuid, p_input jsonb) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare
  v_contact uuid := (p_input ->> 'existing_contact')::uuid;
  c public.contacts;
  v public.vehicles;
  p public.policies;
  item jsonb;
  cars uuid[] := '{}';
  v_car uuid;
  v_policy uuid;
begin
  perform set_config('app.actor', p_actor::text, true);
  if jsonb_array_length(coalesce(p_input -> 'vehicles', '[]')) > 3
    or jsonb_array_length(coalesce(p_input -> 'policies', '[]')) > 5 then
    raise exception 'too many records' using errcode = '22023';
  end if;
  c := jsonb_populate_record(null::public.contacts, coalesce(p_input -> 'person', '{}'));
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
    update public.contacts t set
      rfc = coalesce(t.rfc, c.rfc), curp = coalesce(t.curp, c.curp), phone = coalesce(t.phone, c.phone),
      email = coalesce(t.email, c.email), birth_date = coalesce(t.birth_date, c.birth_date),
      gender = coalesce(t.gender, c.gender), street = coalesce(t.street, c.street),
      ext_number = coalesce(t.ext_number, c.ext_number), int_number = coalesce(t.int_number, c.int_number),
      colony = coalesce(t.colony, c.colony), postal_code = coalesce(t.postal_code, c.postal_code),
      municipality = coalesce(t.municipality, c.municipality), state = coalesce(t.state, c.state),
      country = coalesce(t.country, c.country)
    where t.id = v_contact and t.agent_id = p_agent;
    if not found then raise exception 'contact not found'; end if;
  end if;

  for item in select * from jsonb_array_elements(coalesce(p_input -> 'vehicles', '[]')) loop
    v := jsonb_populate_record(null::public.vehicles, item);
    insert into public.vehicles (agent_id, contact_id, vin, plates, engine_number, brand, sub_brand,
      description, model_year, vehicle_type, origin, use, circulation_state)
    values (p_agent, v_contact, v.vin, v.plates, v.engine_number, v.brand, v.sub_brand, v.description,
      v.model_year, v.vehicle_type, coalesce(v.origin, 'residentes'), v.use, v.circulation_state)
    returning id into v_car;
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
    insert into public.policies (agent_id, vehicle_id, line, insurer, policy_number, start_on, end_on,
      package, payment_frequency, total_premium)
    values (p_agent, v_car, p.line, trim(p.insurer), p.policy_number, p.start_on, p.end_on, p.package,
      p.payment_frequency, p.total_premium)
    returning id into v_policy;
    insert into public.policy_people (agent_id, policy_id, contact_id, role)
    values (p_agent, v_policy, v_contact, 'contratante');
  end loop;
  return v_contact;
end $$;

revoke execute on function public.portfolio_create_client(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.portfolio_create_client(uuid, uuid, jsonb) to service_role;
