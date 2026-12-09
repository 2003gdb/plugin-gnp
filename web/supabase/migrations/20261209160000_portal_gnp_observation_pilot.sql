-- Observation-only pilot. This forward also runs on Carlos's portal history, where the
-- earlier carrier tracking tables and public.messages do not exist.
create table public.gnp_observation_uploads (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents (id) on delete cascade,
  report_kind text not null check (report_kind in (
    'pending_receipts', 'paid_receipts', 'cancelled_receipts', 'renewals')),
  file_name text check (char_length(file_name) between 1 and 255),
  file_sha256 text not null check (file_sha256 ~ '^[0-9a-f]{64}$'),
  header_signature text not null check (char_length(header_signature) between 1 and 500),
  detection_mode text not null check (detection_mode in ('exact', 'fallback_confirmed')),
  source_as_of date,
  diagnostics jsonb not null,
  result_counts jsonb not null default '{}'::jsonb,
  ingested_at timestamptz not null default now(),
  ingested_by uuid not null check (ingested_by = agent_id),
  withdrawn_at timestamptz,
  withdrawn_by uuid,
  check ((withdrawn_at is null and withdrawn_by is null)
    or (withdrawn_at is not null and withdrawn_by is not distinct from agent_id)),
  unique (agent_id, report_kind, file_sha256),
  unique (agent_id, id)
);

create table public.gnp_observations (
  agent_id uuid not null,
  upload_id uuid not null,
  source_row_number integer not null check (source_row_number > 0),
  policy_number text not null check (policy_number ~ '^[0-9]{14}$'),
  external_folio text check (external_folio ~ '^[0-9]{12}$'),
  review_status text not null check (review_status in (
    'matched_candidate', 'ambiguous_policy', 'unmatched_policy')),
  evidence jsonb not null check (jsonb_typeof(evidence) = 'object'),
  primary key (upload_id, source_row_number),
  unique (upload_id, policy_number, external_folio),
  foreign key (agent_id, upload_id)
    references public.gnp_observation_uploads (agent_id, id) on delete cascade
);

alter table public.gnp_observation_uploads enable row level security;
alter table public.gnp_observations enable row level security;
revoke all on public.gnp_observation_uploads, public.gnp_observations
  from public, anon, authenticated, service_role;

create function public.stage_gnp_carrier_upload_batch(p_agent uuid, p_actor uuid, p_files jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  file_payload jsonb;
  report_kind_value text;
  sha text;
  cutoff text;
  source_rows jsonb;
  upload public.gnp_observation_uploads%rowtype;
  result jsonb := '[]'::jsonb;
  evidence_keys constant text[] := array[
    'line', 'client_name', 'amount_centavos', 'currency', 'period_start', 'period_end',
    'channel', 'receipt_type', 'carrier_status', 'raw_carrier_status', 'paid_on',
    'cancelled_on', 'is_additional_contribution', 'renewed_policy_number',
    'policy_version', 'vehicle_description', 'low_mileage_badge', 'renewal_status',
    'rejection_reason', 'start_on', 'end_on', 'payment_frequency',
    'previous_premium_centavos', 'new_premium_centavos'
  ];
begin
  if p_agent is null or p_actor is distinct from p_agent then
    raise exception 'The GNP pilot requires the signed-in agent' using errcode = '42501';
  end if;
  if jsonb_typeof(p_files) is distinct from 'array' then
    raise exception 'Invalid GNP observation batch' using errcode = '22023';
  end if;
  if jsonb_array_length(p_files) not between 1 and 20 then
    raise exception 'Invalid GNP observation batch size' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('gnp_observation_pilot:' || p_agent::text, 0));
  for file_payload in select value from jsonb_array_elements(p_files) loop
    report_kind_value := file_payload ->> 'report_kind';
    sha := file_payload ->> 'file_sha256';
    cutoff := file_payload ->> 'source_as_of';
    if (file_payload ->> 'carrier') is distinct from 'gnp'
      or report_kind_value is null
      or report_kind_value not in ('pending_receipts', 'paid_receipts', 'cancelled_receipts', 'renewals')
      or coalesce(sha, '') !~ '^[0-9a-f]{64}$'
      or (cutoff is not null and cutoff !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') then
      raise exception 'Invalid GNP observation metadata' using errcode = '22023';
    end if;

    source_rows := case report_kind_value when 'renewals' then file_payload -> 'renewals'
      else file_payload -> 'receipts' end;
    if jsonb_typeof(source_rows) is distinct from 'array' then
      raise exception 'Invalid GNP observations' using errcode = '22023';
    end if;
    if jsonb_array_length(source_rows) not between 1 and 50000 then
      raise exception 'Invalid GNP observation count' using errcode = '22023';
    end if;

    select u.* into upload from public.gnp_observation_uploads u
      where u.agent_id = p_agent and u.report_kind = report_kind_value and u.file_sha256 = sha;
    if found then
      result := result || jsonb_build_array(jsonb_build_object(
        'already_imported', true, 'upload_id', upload.id,
        'withdrawn', upload.withdrawn_at is not null, 'counts', upload.result_counts
      ));
      continue;
    end if;

    if exists (
      select from jsonb_array_elements(source_rows) as item(value)
      where jsonb_typeof(item.value) is distinct from 'object'
        or ((item.value ->> 'external_folio') is null) <> (report_kind_value = 'renewals')
    ) then
      raise exception 'Invalid GNP observation rows' using errcode = '22023';
    end if;

    insert into public.gnp_observation_uploads (
      agent_id, report_kind, file_name, file_sha256, header_signature, detection_mode,
      source_as_of, diagnostics, ingested_by
    ) values (
      p_agent, report_kind_value, file_payload ->> 'file_name', sha,
      file_payload ->> 'header_signature', file_payload ->> 'detection_mode', cutoff::date,
      jsonb_strip_nulls(jsonb_build_object(
        'counts', file_payload -> 'counts', 'guardrails', file_payload -> 'guardrails',
        'row_errors', file_payload -> 'row_errors'
      )), p_actor
    ) returning * into upload;

    -- Review classification records only a count category, never a foreign key or a name match.
    with incoming as materialized (
      select item.value ->> 'policy_number' as policy_number,
        item.value ->> 'external_folio' as external_folio,
        (item.value ->> 'source_row_number')::integer as source_row_number,
        coalesce((
          select jsonb_object_agg(field.key, field.value) from jsonb_each(item.value) as field
          where field.key = any(evidence_keys)
        ), '{}'::jsonb) as evidence
      from jsonb_array_elements(source_rows) as item(value)
    ), candidates as materialized (
      select references_to_review.policy_number,
        case count(p.id)
          when 0 then 'unmatched_policy'
          when 1 then 'matched_candidate'
          else 'ambiguous_policy'
        end as review_status
      from (select distinct policy_number from incoming) as references_to_review
      left join public.policies p
        on p.agent_id = p_agent and lower(btrim(p.insurer)) = 'gnp'
        and p.policy_number = references_to_review.policy_number
      group by references_to_review.policy_number
    ), observations as (
      insert into public.gnp_observations (
        agent_id, upload_id, source_row_number, policy_number, external_folio, review_status, evidence
      )
      select p_agent, upload.id, i.source_row_number, i.policy_number, i.external_folio,
        c.review_status, i.evidence
      from incoming i join candidates c on c.policy_number is not distinct from i.policy_number
      returning policy_number, review_status
    )
    update public.gnp_observation_uploads u set result_counts = (
      select jsonb_build_object(
        'observations', count(*), 'new_contacts', 0, 'new_policies', 0, 'updated_policies', 0,
        'matched_policies', count(distinct policy_number) filter (where review_status = 'matched_candidate'),
        'ambiguous_policies', count(distinct policy_number) filter (where review_status = 'ambiguous_policy'),
        'unmatched_policies', count(distinct policy_number) filter (where review_status = 'unmatched_policy')
      )
      from observations
    ) where u.agent_id = p_agent and u.id = upload.id
    returning u.* into upload;

    result := result || jsonb_build_array(jsonb_build_object(
      'already_imported', false, 'upload_id', upload.id, 'withdrawn', false,
      'counts', upload.result_counts
    ));
  end loop;
  return result;
end
$$;

create function public.withdraw_gnp_carrier_upload_batch(
  p_agent uuid, p_actor uuid, p_upload_ids uuid[]
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  withdrawn_count integer;
begin
  if p_agent is null or p_actor is distinct from p_agent then
    raise exception 'The GNP pilot requires the signed-in agent' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_upload_ids), 0) not between 1 and 20
    or cardinality(p_upload_ids) <> (select count(distinct id) from unnest(p_upload_ids) as ids(id)) then
    raise exception 'Invalid GNP withdrawal selection' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('gnp_observation_pilot:' || p_agent::text, 0));
  if cardinality(p_upload_ids) <> (
    select count(*) from public.gnp_observation_uploads u
    where u.agent_id = p_agent and u.id = any(p_upload_ids)
  ) then
    raise exception 'Invalid GNP withdrawal selection' using errcode = '22023';
  end if;

  update public.gnp_observation_uploads u
    set withdrawn_at = now(), withdrawn_by = p_actor
    where u.agent_id = p_agent and u.id = any(p_upload_ids) and u.withdrawn_at is null;
  get diagnostics withdrawn_count = row_count;
  return jsonb_build_object(
    'rolled_back_count', withdrawn_count, 'deleted_policies', 0, 'deleted_contacts', 0
  );
end
$$;

create function public.withdraw_gnp_carrier_upload(p_agent uuid, p_actor uuid, p_upload_id uuid)
returns jsonb
language sql security definer set search_path = ''
as $$
  select jsonb_build_object(
    'rolled_back', (result ->> 'rolled_back_count')::integer = 1, 'upload_id', p_upload_id,
    'deleted_policies', 0, 'deleted_contacts', 0
  ) from public.withdraw_gnp_carrier_upload_batch(p_agent, p_actor, array[p_upload_id]) as withdrawal(result)
$$;

revoke execute on function public.stage_gnp_carrier_upload_batch(uuid, uuid, jsonb),
  public.withdraw_gnp_carrier_upload_batch(uuid, uuid, uuid[]),
  public.withdraw_gnp_carrier_upload(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.stage_gnp_carrier_upload_batch(uuid, uuid, jsonb),
  public.withdraw_gnp_carrier_upload_batch(uuid, uuid, uuid[]),
  public.withdraw_gnp_carrier_upload(uuid, uuid, uuid) to service_role;
