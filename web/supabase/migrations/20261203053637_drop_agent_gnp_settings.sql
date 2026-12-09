-- Use the values supplied for each new policy before removing the retired agent settings.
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
    if p_contact is null or not exists (
      select 1 from public.vehicles where id = p_vehicle and agent_id = p_agent) then
      raise exception 'a policy needs its person and car';
    end if;
    p := jsonb_populate_record(null::public.policies, p_fields);
    insert into public.policies (agent_id, vehicle_id, insurer, policy_number, issued_on, start_on, end_on,
      product, package, indemnity_type, payment_frequency, payments_count, total_premium, business_name,
      payment_channel, discounts, special_authorization, observations)
    values (p_agent, p_vehicle, coalesce(nullif(trim(p.insurer), ''), 'GNP'), p.policy_number, p.issued_on,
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

drop table public.agent_gnp_settings;
