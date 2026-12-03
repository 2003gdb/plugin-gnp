-- A cotización can start without a vehicle. Converting it records exactly one policy.
create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents (id) on delete cascade,
  contact_id uuid not null,
  vehicle_id uuid,
  status text not null default 'cotizando' check (status in ('cotizando', 'cotizada', 'ganada', 'perdida')),
  insurer text check (char_length(insurer) <= 60),
  package text check (char_length(package) <= 120),
  payment_frequency text check (char_length(payment_frequency) <= 40),
  total_premium numeric(12, 2) check (total_premium >= 0),
  start_on date,
  notes text check (char_length(notes) <= 2000),
  policy_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'ganada') = (policy_id is not null)),
  foreign key (agent_id, contact_id) references public.contacts (agent_id, id) on delete cascade,
  foreign key (agent_id, vehicle_id) references public.vehicles (agent_id, id) on delete set null (vehicle_id),
  foreign key (agent_id, policy_id) references public.policies (agent_id, id)
);
create index quotes_contact_idx on public.quotes (agent_id, contact_id, created_at desc, id desc);
create index quotes_vehicle_idx on public.quotes (agent_id, vehicle_id) where vehicle_id is not null;
create unique index quotes_policy_idx on public.quotes (agent_id, policy_id) where policy_id is not null;

alter table public.quotes enable row level security;
create policy "read own quotes" on public.quotes for select to authenticated
  using (agent_id = (select auth.uid()));
revoke all on public.quotes from public, anon, authenticated;
grant select on public.quotes to authenticated;
grant select, insert, update, delete on public.quotes to service_role;

alter table public.field_changes drop constraint field_changes_entity_check;
alter table public.field_changes add constraint field_changes_entity_check
  check (entity in ('contact', 'vehicle', 'policy', 'quote'));
create trigger quotes_touch before update on public.quotes
  for each row execute function public.touch_updated_at();
create trigger quotes_audit after insert or update on public.quotes
  for each row execute function public.audit_changes('quote');

create function public.latest_open_quotes(p_agent uuid, p_contacts uuid[])
  returns table(contact_id uuid, status text)
  language sql stable security invoker set search_path = ''
as $$
  select distinct on (q.contact_id) q.contact_id, q.status
  from public.quotes q
  where q.agent_id = p_agent and q.contact_id = any (p_contacts)
    and q.status in ('cotizando', 'cotizada')
  order by q.contact_id, q.created_at desc, q.id desc
$$;
revoke execute on function public.latest_open_quotes(uuid, uuid[]) from public, anon;
grant execute on function public.latest_open_quotes(uuid, uuid[]) to authenticated, service_role;

create function public.quote_add(p_agent uuid, p_actor uuid, p_contact uuid, p_vehicle uuid)
  returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform set_config('app.actor', p_actor::text, true);
  insert into public.quotes (agent_id, contact_id, vehicle_id)
  values (p_agent, p_contact, p_vehicle)
  returning id into v_id;
  return v_id;
end;
$$;

create function public.quote_win(p_agent uuid, p_actor uuid, p_quote uuid)
  returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare
  q public.quotes;
  v_policy uuid;
begin
  select * into q from public.quotes
  where agent_id = p_agent and id = p_quote for update;
  if not found then raise exception 'quote not found'; end if;
  if q.status = 'ganada' then return q.policy_id; end if;
  if q.vehicle_id is null or q.start_on is null then
    raise exception 'quote needs vehicle and start date' using errcode = '22023';
  end if;

  v_policy := public.portfolio_add(p_agent, p_actor, 'policy', jsonb_build_object(
    'insurer', q.insurer,
    'package', q.package,
    'payment_frequency', q.payment_frequency,
    'total_premium', q.total_premium,
    'start_on', q.start_on,
    'end_on', (q.start_on + interval '1 year')::date,
    'observations', q.notes
  ), q.contact_id, q.vehicle_id);

  update public.quotes set status = 'ganada', policy_id = v_policy
  where agent_id = p_agent and id = p_quote;
  return v_policy;
end;
$$;
revoke execute on function public.quote_add(uuid, uuid, uuid, uuid), public.quote_win(uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.quote_add(uuid, uuid, uuid, uuid), public.quote_win(uuid, uuid, uuid)
  to service_role;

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
    when 'quote' then array['vehicle_id', 'status', 'insurer', 'package', 'payment_frequency',
      'total_premium', 'start_on', 'notes']
    when 'policy' then array['insurer', 'policy_number', 'previous_policy_number', 'issued_on',
      'start_on', 'end_on', 'new_or_renewal', 'business_name', 'product', 'package', 'indemnity_type',
      'payment_channel', 'payment_frequency', 'payments_count', 'net_premium', 'policy_fee',
      'installment_surcharge', 'tax', 'total_premium', 'commission', 'commission_paid', 'payment_status',
      'payment_date', 'special_authorization', 'beneficiary_clause', 'cancelled', 'observations']
  end
$$;

create or replace function public.edit_portfolio_field(p_agent uuid, p_actor uuid, p_entity text, p_id uuid,
  p_field text, p_value jsonb, p_expected timestamptz) returns timestamptz
  language plpgsql security definer set search_path = ''
as $$
declare
  v_table text := case p_entity when 'contact' then 'contacts' when 'vehicle' then 'vehicles'
    when 'policy' then 'policies' when 'quote' then 'quotes' end;
  v_updated timestamptz;
begin
  if v_table is null or not (p_field = any (public.portfolio_editable(p_entity))) then
    raise exception 'field % of % is not editable', p_field, p_entity;
  end if;
  perform set_config('app.actor', p_actor::text, true);
  execute format(
    'update public.%1$I t set %2$I = (jsonb_populate_record(null::public.%1$I, jsonb_build_object(%3$L, $1))).%2$I
     where t.id = $2 and t.agent_id = $3 and t.updated_at = $4 %4$s returning t.updated_at',
    v_table, p_field, p_field, case when p_entity = 'quote' then 'and t.status <> ''ganada''' else '' end)
  using p_value, p_id, p_agent, p_expected into v_updated;
  return v_updated;
end $$;
