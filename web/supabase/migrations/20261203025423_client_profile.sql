-- The client's profile (first tab of the client card): what César knows of each client to sell them more.
-- Business, job, spouse and number of children are edited like the other person fields
-- (edit_portfolio_field) and recorded in field_changes. The notes are free text, saved while typing, and
-- not recorded field by field.
alter table public.contacts
  add column business text check (char_length(business) <= 200),
  add column occupation text check (char_length(occupation) <= 200),
  add column spouse_name text check (char_length(spouse_name) <= 120),
  add column children_count smallint check (children_count between 0 and 30),
  add column notes text check (char_length(notes) <= 5000);

create or replace function public.portfolio_editable(p_entity text) returns text[]
  language sql immutable set search_path = ''
as $$
  select case p_entity
    when 'contact' then array['rfc', 'first_names', 'last_name_1', 'last_name_2', 'person_type',
      'birth_date', 'gender', 'nationality', 'birth_country', 'email', 'phone', 'phone_type',
      'address_type', 'street', 'ext_number', 'int_number', 'postal_code', 'colony', 'municipality',
      'state', 'country', 'business_name', 'incorporation_date', 'mercantile_folio', 'pep', 'pep_agency',
      'pep_role', 'fiscal_regime', 'fiscal_name', 'fiscal_address_same',
      'business', 'occupation', 'spouse_name', 'children_count', 'notes']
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
    'business', 'occupation', 'spouse_name', 'children_count');
