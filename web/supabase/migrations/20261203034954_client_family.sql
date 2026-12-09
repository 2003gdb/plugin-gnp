-- The client's family (Perfil → Familia): spouse, children and others are people of the client's group,
-- so the group and the profile show the same people. Little is asked of them: relationship to the group's
-- main person, age, phone, gender, whether they drive and whether they have insurance elsewhere.
-- A relative César does not contact himself (direct_contact false) lives only in the card, not in the
-- clients table. not_family keeps the suggested relatives César answered "No" to, per group.
-- Replaces the free-text spouse and the children count of 20261203025423 (both empty).
alter table public.contacts
  drop column spouse_name,
  drop column children_count,
  add column relationship text check (relationship in ('pareja', 'hijo', 'otro')),
  add column age smallint check (age between 0 and 120),
  add column drives boolean,
  add column other_insurance boolean,
  add column other_insurer text check (char_length(other_insurer) <= 60),
  add column direct_contact boolean not null default true;

create table public.not_family (
  agent_id uuid not null references public.agents (id) on delete cascade,
  contact_id uuid not null,
  other_id uuid not null,
  primary key (contact_id, other_id),
  foreign key (agent_id, contact_id) references public.contacts (agent_id, id) on delete cascade,
  foreign key (agent_id, other_id) references public.contacts (agent_id, id) on delete cascade
);
-- Server only (service key), like import_batches.
alter table public.not_family enable row level security;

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
    when 'policy' then array['insurer', 'policy_number', 'previous_policy_number', 'issued_on',
      'start_on', 'end_on', 'new_or_renewal', 'business_name', 'product', 'package', 'indemnity_type',
      'payment_channel', 'payment_frequency', 'payments_count', 'net_premium', 'policy_fee',
      'installment_surcharge', 'tax', 'total_premium', 'commission', 'commission_paid', 'payment_status',
      'payment_date', 'special_authorization', 'beneficiary_clause', 'cancelled', 'observations']
  end
$$;

drop trigger contacts_audit on public.contacts;
create trigger contacts_audit after update on public.contacts
  for each row execute function public.audit_changes('contact',
    'name', 'rfc', 'group_main_id', 'first_names', 'last_name_1', 'last_name_2', 'person_type',
    'birth_date', 'gender', 'nationality', 'birth_country', 'email', 'phone', 'phone_type',
    'address_type', 'street', 'ext_number', 'int_number', 'postal_code', 'colony', 'municipality',
    'state', 'country', 'business_name', 'incorporation_date', 'mercantile_folio', 'pep', 'pep_agency',
    'pep_role', 'fiscal_regime', 'fiscal_name', 'fiscal_address_same', 'fiscal_address', 'extra',
    'business', 'occupation', 'relationship', 'age', 'drives', 'other_insurance', 'other_insurer',
    'direct_contact');

-- A new person also takes the family fields; a relative added from Familia comes with direct_contact false.
create or replace function public.portfolio_add(p_agent uuid, p_actor uuid, p_kind text, p_fields jsonb,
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
