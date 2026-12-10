-- Owner's "Preguntas para perfil del cliente" (2026-12-10): income range, conditions or surgeries,
-- medical service and retirement regime on the client's Perfil, plus "depends economically" on each
-- relative of Familia (the economic dependents and their ages). The client's own age reuses `age`.
-- Edited like the other person fields (edit_portfolio_field) and recorded in field_changes.
alter table public.contacts
  add column income_range text check (income_range in ('10_20', '20_40', 'mas_40')),
  add column conditions boolean,
  add column conditions_status text check (char_length(conditions_status) <= 500),
  add column medical_service text check (medical_service in ('imss', 'issste', 'otro')),
  add column medical_service_other text check (char_length(medical_service_other) <= 120),
  add column retirement text check (retirement in ('ley_73', 'decimo_transitorio', 'afore', 'otro')),
  add column retirement_other text check (char_length(retirement_other) <= 120),
  add column economic_dependent boolean;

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
      'name', 'relationship', 'age', 'drives', 'other_insurance', 'other_insurer', 'direct_contact',
      'income_range', 'conditions', 'conditions_status', 'medical_service', 'medical_service_other',
      'retirement', 'retirement_other', 'economic_dependent']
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

create or replace trigger contacts_audit after update on public.contacts
  for each row execute function public.audit_changes('contact',
    'name','rfc','curp','group_main_id','first_names','last_name_1','last_name_2','person_type','birth_date','gender',
    'nationality','birth_country','email','phone','phone_type','address_type','street','ext_number','int_number',
    'postal_code','colony','municipality','state','country','business_name','incorporation_date','mercantile_folio',
    'pep','pep_agency','pep_role','fiscal_regime','fiscal_name','fiscal_address_same','fiscal_address','extra',
    'business','occupation','relationship','age','drives','other_insurance','other_insurer','direct_contact',
    'income_range','conditions','conditions_status','medical_service','medical_service_other',
    'retirement','retirement_other','economic_dependent');
