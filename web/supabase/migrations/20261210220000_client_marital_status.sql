-- Estado civil on the client's Perfil, right after Edad (Carlos, 2026-12-10). Edited like the other
-- person fields (edit_portfolio_field) and recorded in field_changes.
alter table public.contacts
  add column marital_status text check (marital_status in
    ('soltero', 'casado', 'union_libre', 'separado', 'divorciado', 'viudo'));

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
    when 'vehicle' then array['vin', 'plates', 'engine_number', 'brand', 'sub_brand', 'description',
      'model_year', 'vehicle_type', 'origin', 'use', 'circulation_state', 'gnp_catalog_key', 'insured']
    when 'policy' then array['line', 'insurer', 'policy_number', 'previous_policy_number', 'issued_on',
      'start_on', 'end_on', 'new_or_renewal', 'business_name', 'product', 'package', 'indemnity_type',
      'payment_channel', 'payment_frequency', 'payments_count', 'net_premium', 'policy_fee',
      'installment_surcharge', 'tax', 'total_premium', 'commission', 'commission_paid', 'payment_status',
      'payment_date', 'special_authorization', 'beneficiary_clause', 'cancelled', 'observations']
  end
$function$;

create or replace trigger contacts_audit after update on public.contacts
  for each row execute function public.audit_changes('contact',
    'name','rfc','curp','group_main_id','first_names','last_name_1','last_name_2','person_type','birth_date','gender',
    'nationality','birth_country','email','phone','phone_type','address_type','street','ext_number','int_number',
    'postal_code','colony','municipality','state','country','business_name','incorporation_date','mercantile_folio',
    'pep','pep_agency','pep_role','fiscal_regime','fiscal_name','fiscal_address_same','fiscal_address','extra',
    'business','occupation','relationship','age','drives','other_insurance','other_insurer','direct_contact',
    'income_range','conditions','conditions_status','medical_service','medical_service_other',
    'retirement','retirement_other','economic_dependent','marital_status');
