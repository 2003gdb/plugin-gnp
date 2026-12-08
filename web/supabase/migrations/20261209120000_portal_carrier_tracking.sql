-- Multi-carrier append-only observation tables, agent follow-ups, and upload/phone RPCs.
-- Carrier-agnostic (starting with 'gnp'), strictly additive, never infers 'pagado' by disappearance,
-- and enforces strict Field Ownership (carrier uploads never overwrite agent-owned contact fields).

-- 1. Carrier upload ledger (server/service_role only, immutable audit history) -------------------------
create table public.carrier_uploads (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents (id) on delete cascade,
  carrier text not null check (char_length(trim(carrier)) between 1 and 40),
  report_kind text not null check (report_kind in (
    'pending_receipts', 'paid_receipts', 'cancelled_receipts', 'renewals')),
  file_name text check (char_length(file_name) <= 255),
  file_sha256 text not null check (char_length(file_sha256) = 64),
  header_signature text not null check (char_length(header_signature) <= 500),
  detection_mode text not null check (detection_mode in ('exact', 'fallback_confirmed')),
  counts jsonb not null default '{}'::jsonb,
  guardrails text[] not null default '{}',
  row_errors jsonb not null default '[]'::jsonb,
  uploaded_at timestamptz not null default now(),
  rolled_back_at timestamptz,
  unique (agent_id, id)
);

create unique index carrier_uploads_active_sha_idx
  on public.carrier_uploads (agent_id, carrier, report_kind, file_sha256)
  where rolled_back_at is null;

create index carrier_uploads_agent_latest_idx
  on public.carrier_uploads (agent_id, report_kind, uploaded_at desc)
  where rolled_back_at is null;

-- 2. Append-only carrier receipt observations ---------------------------------------------------------
create table public.carrier_receipt_observations (
  id uuid primary key default gen_random_uuid(),
  upload_id uuid not null,
  agent_id uuid not null references public.agents (id) on delete cascade,
  carrier text not null check (char_length(trim(carrier)) between 1 and 40),
  report_kind text not null check (report_kind in (
    'pending_receipts', 'paid_receipts', 'cancelled_receipts')),
  policy_number text not null check (char_length(trim(policy_number)) between 1 and 60),
  external_folio text not null check (char_length(trim(external_folio)) between 1 and 60),
  line text check (line in ('autos', 'vida', 'gastos_medicos', 'hogar', 'danos', 'otro')),
  client_name text not null check (char_length(trim(client_name)) between 1 and 200),
  client_name_key text not null check (char_length(trim(client_name_key)) between 1 and 200),
  amount_centavos bigint not null,
  currency text not null default 'MXN' check (char_length(currency) between 1 and 10),
  period_start date,
  period_end date,
  channel text not null check (channel in ('bank_debit', 'agent_collection', 'unknown')),
  receipt_type text check (char_length(receipt_type) <= 80),
  carrier_status text check (carrier_status in (
    'pendiente', 'pendiente_exigible', 'rechazado', 'pagado', 'cancelado', 'otro')),
  raw_carrier_status text check (char_length(raw_carrier_status) <= 200),
  paid_on date,
  cancelled_on date,
  is_additional_contribution boolean not null default false,
  source_row_number integer not null check (source_row_number > 0),
  observed_at timestamptz not null default now(),
  unique (upload_id, external_folio),
  foreign key (agent_id, upload_id) references public.carrier_uploads (agent_id, id) on delete cascade
);

create index carrier_receipt_observations_folio_idx
  on public.carrier_receipt_observations (agent_id, external_folio, observed_at desc);

create index carrier_receipt_observations_policy_idx
  on public.carrier_receipt_observations (agent_id, policy_number, observed_at desc);

-- 3. Append-only carrier renewal observations ---------------------------------------------------------
create table public.carrier_renewal_observations (
  id uuid primary key default gen_random_uuid(),
  upload_id uuid not null,
  agent_id uuid not null references public.agents (id) on delete cascade,
  carrier text not null check (char_length(trim(carrier)) between 1 and 40),
  policy_number text not null check (char_length(trim(policy_number)) between 1 and 60),
  renewed_policy_number text check (char_length(trim(renewed_policy_number)) between 1 and 60),
  policy_version text check (char_length(policy_version) <= 20),
  line text not null default 'autos' check (line in (
    'autos', 'vida', 'gastos_medicos', 'hogar', 'danos', 'otro')),
  client_name text not null check (char_length(trim(client_name)) between 1 and 200),
  client_name_key text not null check (char_length(trim(client_name_key)) between 1 and 200),
  vehicle_description text check (char_length(vehicle_description) <= 200),
  low_mileage_badge text check (char_length(low_mileage_badge) <= 60),
  renewal_status text not null check (renewal_status in (
    'renovada', 'sin_renovacion_agil', 'cancelada_no_renovable', 'por_renovar', 'otro')),
  rejection_reason text check (char_length(rejection_reason) <= 200),
  start_on date not null,
  end_on date not null,
  payment_frequency text check (char_length(payment_frequency) <= 40),
  channel text not null check (channel in ('bank_debit', 'agent_collection', 'unknown')),
  previous_premium_centavos bigint,
  new_premium_centavos bigint,
  source_row_number integer not null check (source_row_number > 0),
  observed_at timestamptz not null default now(),
  unique (upload_id, policy_number),
  foreign key (agent_id, upload_id) references public.carrier_uploads (agent_id, id) on delete cascade
);

create index carrier_renewal_observations_policy_idx
  on public.carrier_renewal_observations (agent_id, policy_number, observed_at desc);

-- 4. Agent-managed Momento 2 follow-up state (decoupled from carrier truth) ---------------------------
create table public.client_followups (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents (id) on delete cascade,
  contact_id uuid not null,
  policy_id uuid,
  item_key text not null check (char_length(trim(item_key)) between 1 and 160),
  reason text not null check (char_length(trim(reason)) between 1 and 80),
  contacted_at timestamptz not null default now(),
  snooze_until date not null,
  note text check (char_length(note) <= 500),
  undone_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (agent_id, item_key),
  foreign key (agent_id, contact_id) references public.contacts (agent_id, id) on delete cascade,
  foreign key (agent_id, policy_id) references public.policies (agent_id, id) on delete cascade
);

create index client_followups_active_idx
  on public.client_followups (agent_id, undone_at, snooze_until);

create trigger client_followups_touch before update on public.client_followups
  for each row execute function public.touch_updated_at();

-- RLS and service_role-only grants for all four new tables.
alter table public.carrier_uploads enable row level security;
alter table public.carrier_receipt_observations enable row level security;
alter table public.carrier_renewal_observations enable row level security;
alter table public.client_followups enable row level security;

revoke all on public.carrier_uploads, public.carrier_receipt_observations,
  public.carrier_renewal_observations, public.client_followups
  from public, anon, authenticated;

grant select, insert, update, delete on public.carrier_uploads,
  public.carrier_receipt_observations, public.carrier_renewal_observations,
  public.client_followups
  to service_role;

-- 5. Security-definer RPCs ----------------------------------------------------------------------------

create function public.apply_carrier_upload(
  p_agent uuid,
  p_actor uuid,
  p_payload jsonb
) returns jsonb
  language plpgsql security definer set search_path = ''
as $$
declare
  v_carrier text := lower(trim(coalesce(p_payload ->> 'carrier', '')));
  v_report_kind text := trim(coalesce(p_payload ->> 'report_kind', ''));
  v_file_name text := nullif(trim(coalesce(p_payload ->> 'file_name', '')), '');
  v_file_sha256 text := lower(trim(coalesce(p_payload ->> 'file_sha256', '')));
  v_header_signature text := coalesce(p_payload ->> 'header_signature', '');
  v_detection_mode text := trim(coalesce(p_payload ->> 'detection_mode', 'exact'));
  v_counts jsonb := coalesce(p_payload -> 'counts', '{}'::jsonb);
  v_guardrails text[] := coalesce(
    array(select jsonb_array_elements_text(coalesce(p_payload -> 'guardrails', '[]'::jsonb))),
    '{}'::text[]
  );
  v_row_errors jsonb := coalesce(p_payload -> 'row_errors', '[]'::jsonb);
  v_insurer_label text := coalesce(
    nullif(trim(coalesce(p_payload ->> 'insurer_label', '')), ''),
    case v_carrier
      when 'gnp' then 'GNP'
      when 'qualitas' then 'Quálitas'
      when 'axa' then 'AXA'
      when 'chubb' then 'Chubb'
      when 'mapfre' then 'MAPFRE'
      when 'hdi' then 'HDI'
      when 'zurich' then 'Zurich'
      else upper(v_carrier)
    end
  );
  v_rows jsonb := coalesce(
    p_payload -> 'observations',
    case when v_report_kind = 'renewals' then p_payload -> 'renewals' else p_payload -> 'receipts' end,
    '[]'::jsonb
  );
  v_existing_upload uuid;
  v_upload_id uuid;
  v_item jsonb;
  v_policy_number text;
  v_external_folio text;
  v_line text;
  v_client_name text;
  v_client_name_key text;
  v_channel text;
  v_pol record;
  v_ren record;
  v_policy_id uuid;
  v_contact_id uuid;
  v_norm_key text;
  v_prev_policy_number text;
  v_premium numeric(12, 2);
  v_extra jsonb;
  n_observations integer := 0;
  n_new_contacts integer := 0;
  n_new_policies integer := 0;
  n_updated_policies integer := 0;
begin
  perform pg_advisory_xact_lock(hashtext('carrier_upload:' || p_agent::text));
  perform set_config('app.actor', p_actor::text, true);

  select id into v_existing_upload
  from public.carrier_uploads
  where agent_id = p_agent
    and carrier = v_carrier
    and report_kind = v_report_kind
    and file_sha256 = v_file_sha256
    and rolled_back_at is null
  limit 1;

  if v_existing_upload is not null then
    return jsonb_build_object(
      'already_imported', true,
      'upload_id', v_existing_upload
    );
  end if;

  insert into public.carrier_uploads (
    agent_id, carrier, report_kind, file_name, file_sha256,
    header_signature, detection_mode, counts, guardrails, row_errors
  ) values (
    p_agent, v_carrier, v_report_kind, v_file_name, v_file_sha256,
    v_header_signature, v_detection_mode, v_counts, v_guardrails, v_row_errors
  )
  returning id into v_upload_id;

  if v_report_kind in ('pending_receipts', 'paid_receipts', 'cancelled_receipts') then
    for v_item in select * from jsonb_array_elements(v_rows) loop
      v_policy_number := trim(coalesce(v_item ->> 'policy_number', ''));
      v_external_folio := trim(coalesce(v_item ->> 'external_folio', ''));
      v_line := nullif(trim(coalesce(v_item ->> 'line', '')), '');
      v_client_name := trim(coalesce(v_item ->> 'client_name', ''));
      v_client_name_key := coalesce(
        nullif(trim(coalesce(v_item ->> 'client_name_key', '')), ''),
        upper(public.search_norm(regexp_replace(v_client_name, '\s+', ' ', 'g')))
      );
      v_channel := coalesce(nullif(trim(coalesce(v_item ->> 'channel', '')), ''), 'unknown');

      insert into public.carrier_receipt_observations (
        upload_id, agent_id, carrier, report_kind, policy_number, external_folio,
        line, client_name, client_name_key, amount_centavos, currency,
        period_start, period_end, channel, receipt_type, carrier_status,
        raw_carrier_status, paid_on, cancelled_on, is_additional_contribution,
        source_row_number
      ) values (
        v_upload_id, p_agent, v_carrier, v_report_kind, v_policy_number, v_external_folio,
        v_line, v_client_name, v_client_name_key,
        (v_item ->> 'amount_centavos')::bigint,
        coalesce(nullif(trim(coalesce(v_item ->> 'currency', '')), ''), 'MXN'),
        nullif(v_item ->> 'period_start', '')::date,
        nullif(v_item ->> 'period_end', '')::date,
        v_channel,
        nullif(trim(coalesce(v_item ->> 'receipt_type', '')), ''),
        nullif(trim(coalesce(v_item ->> 'carrier_status', '')), ''),
        nullif(trim(coalesce(v_item ->> 'raw_carrier_status', '')), ''),
        nullif(v_item ->> 'paid_on', '')::date,
        nullif(v_item ->> 'cancelled_on', '')::date,
        coalesce((v_item ->> 'is_additional_contribution')::boolean, false),
        (v_item ->> 'source_row_number')::integer
      );
      n_observations := n_observations + 1;
    end loop;

    for v_pol in
      select
        o.policy_number,
        (array_agg(o.client_name order by o.source_row_number))[1] as client_name,
        (array_agg(o.client_name_key order by o.source_row_number))[1] as client_name_key,
        (array_agg(o.line order by o.source_row_number) filter (where o.line is not null))[1] as line,
        (array_agg(o.channel order by o.source_row_number) filter (where o.channel <> 'unknown'))[1] as channel
      from public.carrier_receipt_observations o
      where o.upload_id = v_upload_id
      group by o.policy_number
      order by o.policy_number
    loop
      v_policy_id := null;
      select p.id into v_policy_id
      from public.policies p
      where p.agent_id = p_agent
        and lower(p.insurer) = lower(v_insurer_label)
        and p.policy_number = v_pol.policy_number
      order by p.created_at asc, p.id asc
      limit 1;

      if v_policy_id is not null then
        update public.policies p set
          line = coalesce(v_pol.line, p.line),
          payment_channel = case
            when v_pol.channel is not null and v_pol.channel <> 'unknown' then v_pol.channel
            else p.payment_channel
          end
        where p.id = v_policy_id
          and p.agent_id = p_agent
          and (
            (v_pol.line is not null and p.line is distinct from v_pol.line)
            or (v_pol.channel is not null and v_pol.channel <> 'unknown'
              and p.payment_channel is distinct from v_pol.channel)
          );
        if found then
          n_updated_policies := n_updated_policies + 1;
        end if;
      else
        v_prev_policy_number := null;
        select ro.policy_number into v_prev_policy_number
        from public.carrier_renewal_observations ro
        join public.carrier_uploads u on u.id = ro.upload_id
        where ro.agent_id = p_agent
          and ro.carrier = v_carrier
          and ro.renewed_policy_number = v_pol.policy_number
          and u.rolled_back_at is null
        order by ro.observed_at desc, ro.id desc
        limit 1;

        v_norm_key := public.search_norm(regexp_replace(trim(v_pol.client_name_key), '\s+', ' ', 'g'));
        v_contact_id := null;
        select c.id into v_contact_id
        from public.contacts c
        where c.agent_id = p_agent
          and public.search_norm(regexp_replace(trim(c.name), '\s+', ' ', 'g')) = v_norm_key
        order by c.created_at asc, c.id asc
        limit 1;

        if v_contact_id is null and v_prev_policy_number is not null then
          select pp.contact_id into v_contact_id
          from public.policies p
          join public.policy_people pp
            on pp.agent_id = p.agent_id and pp.policy_id = p.id and pp.role = 'contratante'
          where p.agent_id = p_agent
            and lower(p.insurer) = lower(v_insurer_label)
            and p.policy_number = v_prev_policy_number
          order by p.created_at asc, pp.contact_id asc
          limit 1;
        end if;

        if v_contact_id is null then
          insert into public.contacts (
            agent_id, name, direct_contact, insurers, lines, data
          ) values (
            p_agent,
            v_pol.client_name,
            true,
            array[v_insurer_label],
            case when v_pol.line is not null then array[v_pol.line] else '{}'::text[] end,
            jsonb_build_object(
              '_carrier_upload',
              jsonb_build_object('carrier_upload_id', v_upload_id::text, 'carrier', v_carrier)
            )
          )
          returning id into v_contact_id;
          n_new_contacts := n_new_contacts + 1;
        end if;

        insert into public.policies (
          agent_id, vehicle_id, insurer, policy_number, previous_policy_number,
          line, payment_channel, source
        ) values (
          p_agent,
          null,
          v_insurer_label,
          v_pol.policy_number,
          v_prev_policy_number,
          v_pol.line,
          case when v_pol.channel is not null and v_pol.channel <> 'unknown' then v_pol.channel else null end,
          jsonb_build_object('carrier_upload_id', v_upload_id::text, 'carrier', v_carrier)
        )
        returning id into v_policy_id;

        insert into public.policy_people (agent_id, policy_id, contact_id, role)
        values (p_agent, v_policy_id, v_contact_id, 'contratante');
        n_new_policies := n_new_policies + 1;
      end if;
    end loop;
  elsif v_report_kind = 'renewals' then
    for v_item in select * from jsonb_array_elements(v_rows) loop
      v_policy_number := trim(coalesce(v_item ->> 'policy_number', ''));
      v_client_name := trim(coalesce(v_item ->> 'client_name', ''));
      v_client_name_key := coalesce(
        nullif(trim(coalesce(v_item ->> 'client_name_key', '')), ''),
        upper(public.search_norm(regexp_replace(v_client_name, '\s+', ' ', 'g')))
      );
      v_line := coalesce(nullif(trim(coalesce(v_item ->> 'line', '')), ''), 'autos');
      v_channel := coalesce(nullif(trim(coalesce(v_item ->> 'channel', '')), ''), 'unknown');

      insert into public.carrier_renewal_observations (
        upload_id, agent_id, carrier, policy_number, renewed_policy_number,
        policy_version, line, client_name, client_name_key, vehicle_description,
        low_mileage_badge, renewal_status, rejection_reason, start_on, end_on,
        payment_frequency, channel, previous_premium_centavos, new_premium_centavos,
        source_row_number
      ) values (
        v_upload_id, p_agent, v_carrier, v_policy_number,
        nullif(trim(coalesce(v_item ->> 'renewed_policy_number', '')), ''),
        nullif(trim(coalesce(v_item ->> 'policy_version', '')), ''),
        v_line, v_client_name, v_client_name_key,
        nullif(trim(coalesce(v_item ->> 'vehicle_description', '')), ''),
        nullif(trim(coalesce(v_item ->> 'low_mileage_badge', '')), ''),
        trim(coalesce(v_item ->> 'renewal_status', '')),
        nullif(trim(coalesce(v_item ->> 'rejection_reason', '')), ''),
        (v_item ->> 'start_on')::date,
        (v_item ->> 'end_on')::date,
        nullif(trim(coalesce(v_item ->> 'payment_frequency', '')), ''),
        v_channel,
        nullif(v_item ->> 'previous_premium_centavos', '')::bigint,
        nullif(v_item ->> 'new_premium_centavos', '')::bigint,
        (v_item ->> 'source_row_number')::integer
      );
      n_observations := n_observations + 1;
    end loop;

    for v_ren in
      select *
      from public.carrier_renewal_observations o
      where o.upload_id = v_upload_id
      order by o.source_row_number asc, o.policy_number asc
    loop
      v_premium := case
        when v_ren.previous_premium_centavos is not null
        then round(v_ren.previous_premium_centavos / 100.0, 2)
        else null
      end;
      v_extra := case
        when v_ren.renewal_status = 'cancelada_no_renovable' then
          jsonb_strip_nulls(jsonb_build_object(
            'carrier_renewal_status', v_ren.renewal_status,
            'carrier_rejection_reason', v_ren.rejection_reason
          ))
        else '{}'::jsonb
      end;

      v_policy_id := null;
      select p.id into v_policy_id
      from public.policies p
      where p.agent_id = p_agent
        and lower(p.insurer) = lower(v_insurer_label)
        and p.policy_number = v_ren.policy_number
      order by p.created_at asc, p.id asc
      limit 1;

      if v_policy_id is not null then
        -- Update only carrier-owned fields; never overwrite policies.observations or contact fields.
        update public.policies p set
          line = coalesce(v_ren.line, p.line),
          payment_channel = case
            when v_ren.channel <> 'unknown' then v_ren.channel
            else p.payment_channel
          end,
          start_on = coalesce(v_ren.start_on, p.start_on),
          end_on = coalesce(v_ren.end_on, p.end_on),
          payment_frequency = coalesce(v_ren.payment_frequency, p.payment_frequency),
          renewal_policy_number = coalesce(v_ren.renewed_policy_number, p.renewal_policy_number),
          total_premium = coalesce(p.total_premium, v_premium),
          extra = case when v_extra <> '{}'::jsonb then p.extra || v_extra else p.extra end
        where p.id = v_policy_id
          and p.agent_id = p_agent
          and (
            p.line is distinct from coalesce(v_ren.line, p.line)
            or (v_ren.channel <> 'unknown' and p.payment_channel is distinct from v_ren.channel)
            or p.start_on is distinct from coalesce(v_ren.start_on, p.start_on)
            or p.end_on is distinct from coalesce(v_ren.end_on, p.end_on)
            or p.payment_frequency is distinct from coalesce(v_ren.payment_frequency, p.payment_frequency)
            or p.renewal_policy_number is distinct from coalesce(v_ren.renewed_policy_number, p.renewal_policy_number)
            or (p.total_premium is null and v_premium is not null)
            or (v_extra <> '{}'::jsonb and (p.extra || v_extra) is distinct from p.extra)
          );
        if found then
          n_updated_policies := n_updated_policies + 1;
        end if;
      else
        v_prev_policy_number := null;
        select ro.policy_number into v_prev_policy_number
        from public.carrier_renewal_observations ro
        join public.carrier_uploads u on u.id = ro.upload_id
        where ro.agent_id = p_agent
          and ro.carrier = v_carrier
          and ro.renewed_policy_number = v_ren.policy_number
          and u.rolled_back_at is null
        order by ro.observed_at desc, ro.id desc
        limit 1;

        v_norm_key := public.search_norm(regexp_replace(trim(v_ren.client_name_key), '\s+', ' ', 'g'));
        v_contact_id := null;
        select c.id into v_contact_id
        from public.contacts c
        where c.agent_id = p_agent
          and public.search_norm(regexp_replace(trim(c.name), '\s+', ' ', 'g')) = v_norm_key
        order by c.created_at asc, c.id asc
        limit 1;

        if v_contact_id is null then
          insert into public.contacts (
            agent_id, name, direct_contact, insurers, lines, data
          ) values (
            p_agent,
            v_ren.client_name,
            true,
            array[v_insurer_label],
            array[v_ren.line],
            jsonb_build_object(
              '_carrier_upload',
              jsonb_build_object('carrier_upload_id', v_upload_id::text, 'carrier', v_carrier)
            )
          )
          returning id into v_contact_id;
          n_new_contacts := n_new_contacts + 1;
        end if;

        insert into public.policies (
          agent_id, vehicle_id, insurer, policy_number, previous_policy_number,
          renewal_policy_number, line, payment_channel, payment_frequency,
          start_on, end_on, total_premium, extra, source
        ) values (
          p_agent,
          null,
          v_insurer_label,
          v_ren.policy_number,
          v_prev_policy_number,
          v_ren.renewed_policy_number,
          v_ren.line,
          case when v_ren.channel <> 'unknown' then v_ren.channel else null end,
          v_ren.payment_frequency,
          v_ren.start_on,
          v_ren.end_on,
          v_premium,
          v_extra,
          jsonb_build_object('carrier_upload_id', v_upload_id::text, 'carrier', v_carrier)
        )
        returning id into v_policy_id;

        insert into public.policy_people (agent_id, policy_id, contact_id, role)
        values (p_agent, v_policy_id, v_contact_id, 'contratante');
        n_new_policies := n_new_policies + 1;
      end if;

      if v_ren.renewed_policy_number is not null then
        update public.policies p set
          previous_policy_number = v_ren.policy_number
        where p.agent_id = p_agent
          and lower(p.insurer) = lower(v_insurer_label)
          and p.policy_number = v_ren.renewed_policy_number
          and p.previous_policy_number is null;
      end if;
    end loop;
  end if;

  update public.carrier_uploads
  set counts = v_counts || jsonb_build_object(
    'observations', n_observations,
    'new_contacts', n_new_contacts,
    'new_policies', n_new_policies,
    'updated_policies', n_updated_policies
  )
  where id = v_upload_id;

  return jsonb_build_object(
    'already_imported', false,
    'upload_id', v_upload_id,
    'counts', jsonb_build_object(
      'observations', n_observations,
      'new_contacts', n_new_contacts,
      'new_policies', n_new_policies,
      'updated_policies', n_updated_policies
    )
  );
end $$;

create function public.rollback_carrier_upload(
  p_agent uuid,
  p_actor uuid,
  p_upload_id uuid
) returns jsonb
  language plpgsql security definer set search_path = ''
as $$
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
    and not exists (select 1 from public.quotes q where q.agent_id = p_agent and q.contact_id = c.id)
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
    and not exists (select 1 from public.quotes q where q.agent_id = p_agent and q.policy_id = p.id)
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
end $$;

create function public.toggle_client_followup(
  p_agent uuid,
  p_actor uuid,
  p_contact_id uuid,
  p_policy_id uuid,
  p_item_key text,
  p_reason text,
  p_done boolean,
  p_snooze_until date,
  p_note text default null
) returns jsonb
  language plpgsql security definer set search_path = ''
as $$
declare
  v_key text := trim(coalesce(p_item_key, ''));
  v_row public.client_followups;
begin
  perform set_config('app.actor', p_actor::text, true);

  if not exists (
    select 1 from public.contacts
    where id = p_contact_id and agent_id = p_agent
  ) then
    raise exception 'contact not found' using errcode = '22023';
  end if;

  if p_policy_id is not null and not exists (
    select 1 from public.policies
    where id = p_policy_id and agent_id = p_agent
  ) then
    raise exception 'policy not found' using errcode = '22023';
  end if;

  if v_key = '' then
    raise exception 'item_key is required' using errcode = '22023';
  end if;

  if p_done is true then
    if p_snooze_until is null then
      raise exception 'snooze_until is required' using errcode = '22023';
    end if;

    insert into public.client_followups (
      agent_id, contact_id, policy_id, item_key, reason,
      contacted_at, snooze_until, note, undone_at, updated_at
    ) values (
      p_agent, p_contact_id, p_policy_id, v_key, trim(coalesce(p_reason, '')),
      now(), p_snooze_until, p_note, null, now()
    )
    on conflict (agent_id, item_key) do update set
      contact_id = excluded.contact_id,
      policy_id = excluded.policy_id,
      reason = excluded.reason,
      contacted_at = now(),
      snooze_until = excluded.snooze_until,
      note = coalesce(excluded.note, public.client_followups.note),
      undone_at = null,
      updated_at = now()
    returning * into v_row;

    return jsonb_build_object(
      'ok', true,
      'done', true,
      'followup_id', v_row.id,
      'item_key', v_row.item_key,
      'contacted_at', v_row.contacted_at,
      'snooze_until', v_row.snooze_until,
      'undone_at', v_row.undone_at
    );
  end if;

  update public.client_followups
  set undone_at = now(), updated_at = now()
  where agent_id = p_agent
    and item_key = v_key
  returning * into v_row;

  return jsonb_build_object(
    'ok', true,
    'done', false,
    'followup_id', v_row.id,
    'item_key', v_key,
    'undone_at', v_row.undone_at
  );
end $$;

create function public.set_contact_phone(
  p_agent uuid,
  p_actor uuid,
  p_contact_id uuid,
  p_phone text
) returns jsonb
  language plpgsql security definer set search_path = ''
as $$
declare
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
  v_digits text;
  v_keys text[];
  v_conflict_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('contact_phone:' || p_agent::text));
  perform set_config('app.actor', p_actor::text, true);

  if not exists (
    select 1 from public.contacts
    where id = p_contact_id and agent_id = p_agent
  ) then
    raise exception 'contact not found' using errcode = '22023';
  end if;

  if v_phone is null or char_length(v_phone) > 20 then
    return jsonb_build_object('ok', false, 'code', 'invalid_phone');
  end if;

  v_digits := regexp_replace(v_phone, '[^0-9]', '', 'g');
  if v_digits = '' then
    return jsonb_build_object('ok', false, 'code', 'invalid_phone');
  end if;

  if v_digits ~ '^52[0-9]{10}$' then
    v_keys := array[v_digits, '521' || substring(v_digits from 3), substring(v_digits from 3)];
  elsif v_digits ~ '^521[0-9]{10}$' then
    v_keys := array['52' || substring(v_digits from 4), v_digits, substring(v_digits from 4)];
  elsif v_digits ~ '^[0-9]{10}$' then
    v_keys := array[v_digits, '52' || v_digits, '521' || v_digits];
  else
    v_keys := array[v_digits];
  end if;

  select c.id into v_conflict_id
  from public.contacts c
  where c.agent_id = p_agent
    and c.id <> p_contact_id
    and (
      c.phone = v_phone
      or (c.phone is not null and regexp_replace(c.phone, '[^0-9]', '', 'g') = any(v_keys))
      or (c.wa_id is not null and regexp_replace(c.wa_id, '[^0-9]', '', 'g') = any(v_keys))
    )
  order by c.created_at asc, c.id asc
  limit 1;

  if v_conflict_id is not null then
    return jsonb_build_object(
      'ok', false,
      'code', 'duplicate_phone',
      'conflict_contact_id', v_conflict_id
    );
  end if;

  update public.contacts
  set phone = v_phone
  where id = p_contact_id and agent_id = p_agent;

  return jsonb_build_object('ok', true, 'phone', v_phone);
end $$;

revoke execute on function
  public.apply_carrier_upload(uuid, uuid, jsonb),
  public.rollback_carrier_upload(uuid, uuid, uuid),
  public.toggle_client_followup(uuid, uuid, uuid, uuid, text, text, boolean, date, text),
  public.set_contact_phone(uuid, uuid, uuid, text)
  from public, anon, authenticated;

grant execute on function
  public.apply_carrier_upload(uuid, uuid, jsonb),
  public.rollback_carrier_upload(uuid, uuid, uuid),
  public.toggle_client_followup(uuid, uuid, uuid, uuid, text, text, boolean, date, text),
  public.set_contact_phone(uuid, uuid, uuid, text)
  to service_role;
