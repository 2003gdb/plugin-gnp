-- The date the agent records for the next vehicle verification, shown in the CRM calendar.
alter table public.vehicles add column verification_due_on date;

create index vehicles_agent_verification_idx
  on public.vehicles (agent_id, verification_due_on)
  where verification_due_on is not null;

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
      'model_year', 'vehicle_type', 'origin', 'use', 'circulation_state', 'gnp_catalog_key', 'insured', 'verification_due_on']
    when 'policy' then array['line', 'insurer', 'policy_number', 'previous_policy_number', 'issued_on',
      'start_on', 'end_on', 'new_or_renewal', 'business_name', 'product', 'package', 'indemnity_type',
      'payment_channel', 'payment_frequency', 'payments_count', 'net_premium', 'policy_fee',
      'installment_surcharge', 'tax', 'total_premium', 'commission', 'commission_paid', 'payment_status',
      'payment_date', 'special_authorization', 'beneficiary_clause', 'cancelled', 'cancel_cause',
      'observations']
  end
$function$;

-- Preserve the recorded date when duplicate vehicle records are merged.
create or replace function public.merge_vehicles(
  p_agent uuid, p_actor uuid, p_keep_id uuid, p_drop_id uuid, p_overrides jsonb default '{}'::jsonb
) returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  vehicle_version text;
  verification_date date;
begin
  perform set_config('app.actor', p_actor::text, true);
  perform 1 from public.vehicles where agent_id = p_agent and id in (p_keep_id, p_drop_id)
    order by id for update;
  select case when p_overrides ? 'version' then nullif(trim(p_overrides ->> 'version'), '')
    else coalesce(k.version, d.version) end,
    case when p_overrides ? 'verification_due_on' then (p_overrides ->> 'verification_due_on')::date
      else coalesce(k.verification_due_on, d.verification_due_on) end
    into vehicle_version, verification_date
    from public.vehicles k, public.vehicles d where k.agent_id = p_agent and d.agent_id = p_agent
    and k.id = p_keep_id and d.id = p_drop_id;
  if not found then raise exception 'vehicle not found' using errcode = '22023'; end if;
  update public.vehicles set version = vehicle_version, verification_due_on = verification_date
    where agent_id = p_agent and id = p_keep_id
      and (version, verification_due_on) is distinct from (vehicle_version, verification_date);
  update public.client_documents set vehicle_id = p_keep_id
    where agent_id = p_agent and vehicle_id = p_drop_id;
  return crm_intake.merge_vehicles(p_agent, p_actor, p_keep_id, p_drop_id, p_overrides);
end $$;
