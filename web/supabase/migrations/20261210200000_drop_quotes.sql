-- Quotes go away (Carlos, 2026-12-10: "Borrar todo"). Prod had 0 quotes and 0 quote changes.
-- Removes the quote functions, the 'quote' entity from editing and history, the rollback guards
-- that looked at quotes, and the table itself (its triggers and policy go with it).

drop function if exists public.latest_open_quotes(uuid, uuid[]);
drop function if exists public.quote_add(uuid, uuid, uuid, uuid);
drop function if exists public.quote_win(uuid, uuid, uuid);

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
      'retirement', 'retirement_other', 'economic_dependent']
    when 'vehicle' then array['vin', 'plates', 'engine_number', 'brand', 'sub_brand', 'description',
      'model_year', 'vehicle_type', 'origin', 'use', 'circulation_state', 'gnp_catalog_key', 'insured']
    when 'policy' then array['line', 'insurer', 'policy_number', 'previous_policy_number', 'issued_on',
      'start_on', 'end_on', 'new_or_renewal', 'business_name', 'product', 'package', 'indemnity_type',
      'payment_channel', 'payment_frequency', 'payments_count', 'net_premium', 'policy_fee',
      'installment_surcharge', 'tax', 'total_premium', 'commission', 'commission_paid', 'payment_status',
      'payment_date', 'special_authorization', 'beneficiary_clause', 'cancelled', 'observations']
  end
$function$;

create or replace function public.edit_portfolio_field(p_agent uuid, p_actor uuid, p_entity text, p_id uuid, p_field text, p_value jsonb, p_expected timestamp with time zone)
 returns timestamp with time zone
 language plpgsql
 security definer
 set search_path to ''
as $function$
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
end $function$;

create or replace function public.rollback_carrier_upload(p_agent uuid, p_actor uuid, p_upload_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_candidate_contacts uuid[] := '{}'::uuid[];
  n_deleted_policies integer := 0;
  n_deleted_contacts integer := 0;
begin
  perform pg_advisory_xact_lock(hashtext('carrier_upload:' || p_agent::text));
  perform set_config('app.actor', p_actor::text, true);

  update public.carrier_uploads
  set rolled_back_at = now()
  where id = p_upload_id
    and agent_id = p_agent
    and rolled_back_at is null;

  if not found then
    return jsonb_build_object(
      'rolled_back', false,
      'upload_id', p_upload_id,
      'deleted_policies', 0,
      'deleted_contacts', 0
    );
  end if;

  -- Snapshot untouched contacts created exclusively by this upload BEFORE cascading policy triggers run.
  select coalesce(array_agg(c.id), '{}'::uuid[])
  into v_candidate_contacts
  from public.contacts c
  where c.agent_id = p_agent
    and c.data -> '_carrier_upload' ->> 'carrier_upload_id' = p_upload_id::text
    and c.created_at = c.updated_at
    and c.phone is null
    and c.email is null
    and c.notes is null
    and c.rfc is null
    and c.curp is null
    and not exists (
      select 1 from public.field_changes fc
      where fc.agent_id = p_agent and fc.entity = 'contact' and fc.entity_id = c.id
    )
    and not exists (select 1 from public.messages m where m.contact_id = c.id)
    and not exists (select 1 from public.vehicles v where v.agent_id = p_agent and v.contact_id = c.id)
    and not exists (select 1 from public.client_followups cf where cf.agent_id = p_agent and cf.contact_id = c.id)
    and not exists (select 1 from public.contacts g where g.agent_id = p_agent and g.group_main_id = c.id);

  delete from public.policies p
  where p.agent_id = p_agent
    and p.source ->> 'carrier_upload_id' = p_upload_id::text
    and p.created_at = p.updated_at
    and not exists (
      select 1 from public.field_changes fc
      where fc.agent_id = p_agent and fc.entity = 'policy' and fc.entity_id = p.id
        and fc.field <> '(alta)'
    )
    and not exists (select 1 from public.policy_receipts pr where pr.agent_id = p_agent and pr.policy_id = p.id)
    and not exists (select 1 from public.policy_commission_deposits d where d.agent_id = p_agent and d.policy_id = p.id)
    and not exists (select 1 from public.client_followups cf where cf.agent_id = p_agent and cf.policy_id = p.id);
  get diagnostics n_deleted_policies = row_count;

  if cardinality(v_candidate_contacts) > 0 then
    delete from public.contacts c
    where c.agent_id = p_agent
      and c.id = any(v_candidate_contacts)
      and not exists (select 1 from public.policy_people pp where pp.agent_id = p_agent and pp.contact_id = c.id)
      and not exists (select 1 from public.messages m where m.contact_id = c.id);
    get diagnostics n_deleted_contacts = row_count;
  end if;

  return jsonb_build_object(
    'rolled_back', true,
    'upload_id', p_upload_id,
    'deleted_policies', n_deleted_policies,
    'deleted_contacts', n_deleted_contacts
  );
end $function$;

alter table public.field_changes drop constraint field_changes_entity_check;
alter table public.field_changes add constraint field_changes_entity_check
  check (entity = any (array['contact', 'vehicle', 'policy']));

drop table public.quotes;
