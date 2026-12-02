-- Edits of people, cars and policies from the portal (docs/portal/crm-groups-cars-policies.md, steps 3-7).
-- The server checks who may edit (the agent, or an admin acting for them) and then calls these functions
-- with the service key; each one sets app.actor so field_changes records who made the change. Only the
-- columns listed here can change, and every edit compares updated_at so a stale screen never overwrites.

-- Search also finds a client by the serie, plates or policy number of any of their cars and policies.
create index vehicles_search_trgm on public.vehicles
  using gin ((lower(coalesce(vin, '') || ' ' || replace(coalesce(plates, ''), '-', ''))) extensions.gin_trgm_ops);
create index policies_number_trgm on public.policies
  using gin (lower(coalesce(policy_number, '')) extensions.gin_trgm_ops);

create function public.agent_portfolio_matches(p_pattern text) returns setof uuid
  language sql stable security invoker set search_path = ''
as $$
  select v.contact_id from public.vehicles v
  where v.contact_id is not null
    and lower(coalesce(v.vin, '') || ' ' || replace(coalesce(v.plates, ''), '-', '')) like p_pattern
  union
  select pp.contact_id from public.policy_people pp
  join public.policies p on p.id = pp.policy_id
  where lower(coalesce(p.policy_number, '')) like p_pattern
  limit 200
$$;
revoke execute on function public.agent_portfolio_matches(text) from public, anon;
grant execute on function public.agent_portfolio_matches(text) to authenticated;

create function public.portfolio_editable(p_entity text) returns text[]
  language sql immutable set search_path = ''
as $$
  select case p_entity
    when 'contact' then array['rfc', 'first_names', 'last_name_1', 'last_name_2', 'person_type',
      'birth_date', 'gender', 'nationality', 'birth_country', 'email', 'phone', 'phone_type',
      'address_type', 'street', 'ext_number', 'int_number', 'postal_code', 'colony', 'municipality',
      'state', 'country', 'business_name', 'incorporation_date', 'mercantile_folio', 'pep', 'pep_agency',
      'pep_role', 'fiscal_regime', 'fiscal_name', 'fiscal_address_same']
    when 'vehicle' then array['vin', 'plates', 'engine_number', 'brand', 'sub_brand', 'description',
      'model_year', 'vehicle_type', 'origin', 'use', 'circulation_state', 'gnp_catalog_key', 'insured']
    when 'policy' then array['insurer', 'policy_number', 'previous_policy_number', 'issued_on',
      'start_on', 'end_on', 'new_or_renewal', 'business_name', 'product', 'package', 'indemnity_type',
      'payment_channel', 'payment_frequency', 'payments_count', 'net_premium', 'policy_fee',
      'installment_surcharge', 'tax', 'total_premium', 'commission', 'commission_paid', 'payment_status',
      'payment_date', 'special_authorization', 'beneficiary_clause', 'cancelled', 'observations']
  end
$$;

-- One field of one row. Returns the new updated_at, or null when the row changed meanwhile or is not
-- the agent's (the caller tells the user to reload).
create function public.edit_portfolio_field(p_agent uuid, p_actor uuid, p_entity text, p_id uuid,
  p_field text, p_value jsonb, p_expected timestamptz) returns timestamptz
  language plpgsql security definer set search_path = ''
as $$
declare
  v_table text := case p_entity when 'contact' then 'contacts' when 'vehicle' then 'vehicles'
    when 'policy' then 'policies' end;
  v_updated timestamptz;
begin
  if v_table is null or not (p_field = any (public.portfolio_editable(p_entity))) then
    raise exception 'field % of % is not editable', p_field, p_entity;
  end if;
  perform set_config('app.actor', p_actor::text, true);
  execute format(
    'update public.%1$I t set %2$I = (jsonb_populate_record(null::public.%1$I, jsonb_build_object(%3$L, $1))).%2$I
     where t.id = $2 and t.agent_id = $3 and t.updated_at = $4 returning t.updated_at',
    v_table, p_field, p_field)
  using p_value, p_id, p_agent, p_expected into v_updated;
  return v_updated;
end $$;
revoke execute on function public.edit_portfolio_field(uuid, uuid, text, uuid, text, jsonb, timestamptz)
  from public, anon, authenticated;
grant execute on function public.edit_portfolio_field(uuid, uuid, text, uuid, text, jsonb, timestamptz)
  to service_role;

-- Groups: 'add' puts p_contact in the group of p_main, 'remove' takes it out, 'make_main' makes it the
-- group's main person. A group has one level: a main person cannot join another group.
create function public.set_group(p_agent uuid, p_actor uuid, p_op text, p_contact uuid, p_main uuid)
  returns void
  language plpgsql security definer set search_path = ''
as $$
declare
  v_main uuid;
begin
  perform set_config('app.actor', p_actor::text, true);
  if not exists (select 1 from public.contacts where id = p_contact and agent_id = p_agent) then
    raise exception 'contact not found';
  end if;
  if p_op = 'add' then
    if exists (select 1 from public.contacts where agent_id = p_agent and group_main_id = p_contact) then
      raise exception 'this person is the main person of a group';
    end if;
    select coalesce(group_main_id, id) into v_main from public.contacts where id = p_main and agent_id = p_agent;
    if v_main is null or v_main = p_contact then raise exception 'group not found'; end if;
    update public.contacts set group_main_id = v_main where id = p_contact and agent_id = p_agent;
  elsif p_op = 'remove' then
    update public.contacts set group_main_id = null where id = p_contact and agent_id = p_agent;
  elsif p_op = 'make_main' then
    select group_main_id into v_main from public.contacts where id = p_contact and agent_id = p_agent;
    if v_main is null then return; end if;
    update public.contacts set group_main_id = null where id = p_contact and agent_id = p_agent;
    update public.contacts set group_main_id = p_contact
    where agent_id = p_agent and (group_main_id = v_main or id = v_main) and id <> p_contact;
  else
    raise exception 'unknown group operation %', p_op;
  end if;
end $$;
revoke execute on function public.set_group(uuid, uuid, text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.set_group(uuid, uuid, text, uuid, uuid) to service_role;

-- New person (joins p_contact's group), car (of p_contact) or policy (of p_vehicle, with p_contact as
-- contratante; César's GNP settings fill what the form leaves empty). Returns the new id.
create function public.portfolio_add(p_agent uuid, p_actor uuid, p_kind text, p_fields jsonb,
  p_contact uuid, p_vehicle uuid) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_main uuid;
  s public.agent_gnp_settings;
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
      birth_date, gender, group_main_id)
    values (p_agent, coalesce(nullif(trim(c.name), ''), concat_ws(' ', c.first_names, c.last_name_1, c.last_name_2)),
      c.first_names, c.last_name_1, c.last_name_2, c.rfc, c.phone, c.email, c.birth_date, c.gender, v_main)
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
    if p_contact is null or not exists (
      select 1 from public.vehicles where id = p_vehicle and agent_id = p_agent) then
      raise exception 'a policy needs its person and car';
    end if;
    p := jsonb_populate_record(null::public.policies, p_fields);
    select * into s from public.agent_gnp_settings where agent_id = p_agent;
    insert into public.policies (agent_id, vehicle_id, insurer, policy_number, issued_on, start_on, end_on,
      product, package, indemnity_type, payment_frequency, payments_count, total_premium, business_name,
      payment_channel, discounts, special_authorization, observations)
    values (p_agent, p_vehicle, coalesce(nullif(trim(p.insurer), ''), 'GNP'), p.policy_number, p.issued_on,
      p.start_on, p.end_on, p.product, p.package, p.indemnity_type, p.payment_frequency, p.payments_count,
      p.total_premium, coalesce(p.business_name, s.business_name), coalesce(p.payment_channel, s.payment_channel),
      coalesce(s.discounts, '{}'), coalesce(p.special_authorization, s.special_authorization), p.observations)
    returning id into v_id;
    insert into public.policy_people (agent_id, policy_id, contact_id, role)
    values (p_agent, v_id, p_contact, 'contratante');
  else
    raise exception 'unknown kind %', p_kind;
  end if;
  return v_id;
end $$;
revoke execute on function public.portfolio_add(uuid, uuid, text, jsonb, uuid, uuid) from public, anon, authenticated;
grant execute on function public.portfolio_add(uuid, uuid, text, jsonb, uuid, uuid) to service_role;
