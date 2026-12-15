-- Why a policy was cancelled (owner, 2026-12-15). César picks it when he marks the policy cancelled.
-- Finanzas uses it: only a cancellation at the client's request or by the insurer returns prima to
-- the client, and the insurer takes back 10% of that prima neta from the next commission payment.
alter table public.policies
  add column cancel_cause text
  constraint policies_cancel_cause_check check (
    cancel_cause in ('falta_pago', 'a_peticion', 'perdida_total', 'sustitucion', 'aseguradora')
  );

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
      'payment_date', 'special_authorization', 'beneficiary_clause', 'cancelled', 'cancel_cause',
      'observations']
  end
$function$;
