-- Retain a report's effective day independently of the upload timestamp.
alter table public.carrier_uploads add column source_as_of date;

-- Read-only check for the review step. The write repeats it under the per-agent upload lock.
create function public.carrier_report_date_issue(
  p_agent uuid, p_carrier text, p_kind text, p_report text, p_sha text, p_cutoff date
) returns text language sql stable security invoker set search_path = ''
as $$
  select case
    when exists (
      select 1 from public.carrier_uploads u
      where u.agent_id = p_agent and u.carrier = p_carrier and u.report_kind = p_kind
        and u.file_sha256 = p_sha and u.rolled_back_at is null
    ) then null
    when p_cutoff > (now() at time zone 'America/Mexico_City')::date
      then 'report_date_future'
    when p_kind not in ('pending_receipts', 'renewals') then null
    when p_cutoff is null then 'report_date_required'
    when exists (
      select 1 from public.carrier_uploads u
      where u.agent_id = p_agent and u.carrier = p_carrier and u.report_kind = p_kind
        and (u.source_report is not distinct from p_report or u.source_report is null)
        and u.rolled_back_at is null
        and coalesce(u.source_as_of, (u.uploaded_at at time zone 'America/Mexico_City')::date) > p_cutoff
    ) then 'report_date_older'
    else null
  end;
$$;

revoke all on function public.carrier_report_date_issue(uuid, text, text, text, text, date)
  from public, anon, authenticated;
grant execute on function public.carrier_report_date_issue(uuid, text, text, text, text, date)
  to service_role;

-- Replace the import function in a forward migration. Historical payment and cancellation
-- observations remain additive. They may complete unknown fields on an existing policy.
create or replace function public.apply_carrier_upload(p_agent uuid, p_actor uuid, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_carrier text := lower(trim(coalesce(p_payload ->> 'carrier', '')));
  v_report_kind text := trim(coalesce(p_payload ->> 'report_kind', ''));
  v_insurer_label text := trim(coalesce(p_payload ->> 'insurer_label', ''));
  v_insurer_key text;
  v_source_report text := nullif(trim(coalesce(p_payload ->> 'source_report', '')), '');
  v_file_name text := nullif(trim(coalesce(p_payload ->> 'file_name', '')), '');
  v_file_sha256 text := lower(trim(coalesce(p_payload ->> 'file_sha256', '')));
  v_header_signature text := coalesce(p_payload ->> 'header_signature', '');
  v_detection_mode text := trim(coalesce(p_payload ->> 'detection_mode', 'exact'));
  v_counts jsonb := coalesce(p_payload -> 'counts', '{}'::jsonb);
  v_guardrails text[] := coalesce(
    array(select jsonb_array_elements_text(coalesce(p_payload -> 'guardrails', '[]'::jsonb))),
    '{}'::text[]);
  v_row_errors jsonb := coalesce(p_payload -> 'row_errors', '[]'::jsonb);
  v_rows jsonb;
  v_existing_upload uuid;
  v_upload_id uuid;
  v_source_as_of date := (p_payload ->> 'source_as_of')::date;
  v_date_issue text;
  v_item jsonb;
  v_policy_number text;
  v_external_folio text;
  v_line text;
  v_client_name text;
  v_client_name_key text;
  v_channel text;
  v_row_extra jsonb;
  v_pol record;
  v_ren record;
  v_iss record;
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
  if v_carrier = '' or v_insurer_label = '' or v_report_kind = '' then
    raise exception 'carrier, insurer_label and report_kind are required' using errcode = '22023';
  end if;
  if v_report_kind not in (
    'pending_receipts', 'paid_receipts', 'cancelled_receipts', 'renewals', 'policy_cancellations',
    'issued_policies') then
    raise exception 'unknown report_kind: %', v_report_kind using errcode = '22023';
  end if;
  v_insurer_key := public.insurer_key(v_insurer_label);
  v_rows := coalesce(
    p_payload -> 'observations',
    case v_report_kind
      when 'renewals' then p_payload -> 'renewals'
      when 'policy_cancellations' then p_payload -> 'policy_cancellations'
      when 'issued_policies' then p_payload -> 'issued_policies'
      else p_payload -> 'receipts'
    end,
    '[]'::jsonb);

  perform pg_advisory_xact_lock(hashtext('carrier_upload:' || p_agent::text));
  perform set_config('app.actor', p_actor::text, true);

  select id into v_existing_upload
  from public.carrier_uploads
  where agent_id = p_agent and carrier = v_carrier and report_kind = v_report_kind
    and file_sha256 = v_file_sha256 and rolled_back_at is null
  limit 1;

  if v_existing_upload is not null then
    return jsonb_build_object('already_imported', true, 'upload_id', v_existing_upload,
      'counts', jsonb_build_object('observations', 0, 'new_contacts', 0, 'new_policies', 0,
        'updated_policies', 0));
  end if;

  v_date_issue := public.carrier_report_date_issue(
    p_agent, v_carrier, v_report_kind, v_source_report, v_file_sha256, v_source_as_of);
  if v_date_issue is not null then
    raise exception using errcode = 'P0001', message = v_date_issue;
  end if;

  insert into public.carrier_uploads (
    agent_id, carrier, report_kind, source_report, file_name, file_sha256,
    header_signature, detection_mode, counts, guardrails, row_errors, source_as_of
  ) values (
    p_agent, v_carrier, v_report_kind, v_source_report, v_file_name, v_file_sha256,
    v_header_signature, v_detection_mode, v_counts, v_guardrails, v_row_errors, v_source_as_of
  ) returning id into v_upload_id;

  if v_report_kind in ('pending_receipts', 'paid_receipts', 'cancelled_receipts') then
    for v_item in select * from jsonb_array_elements(v_rows) loop
      v_policy_number := trim(coalesce(v_item ->> 'policy_number', ''));
      v_external_folio := trim(coalesce(v_item ->> 'external_folio', ''));
      v_line := nullif(trim(coalesce(v_item ->> 'line', '')), '');
      v_client_name := trim(coalesce(v_item ->> 'client_name', ''));
      v_client_name_key := coalesce(
        nullif(trim(coalesce(v_item ->> 'client_name_key', '')), ''),
        upper(public.search_norm(regexp_replace(v_client_name, '\s+', ' ', 'g'))));
      v_channel := coalesce(nullif(trim(coalesce(v_item ->> 'channel', '')), ''), 'unknown');
      v_row_extra := case when jsonb_typeof(v_item -> 'extra') = 'object' then v_item -> 'extra' else '{}'::jsonb end;

      insert into public.carrier_receipt_observations (
        upload_id, agent_id, carrier, report_kind, policy_number, external_folio,
        line, client_name, client_name_key, amount_centavos, currency,
        period_start, period_end, channel, receipt_type, carrier_status,
        raw_carrier_status, paid_on, cancelled_on, is_additional_contribution,
        source_row_number, extra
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
        (v_item ->> 'source_row_number')::integer,
        v_row_extra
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
        and public.insurer_key(p.insurer) = v_insurer_key
        and public.policy_number_key(p.policy_number) = public.policy_number_key(v_pol.policy_number)
      order by p.created_at asc, p.id asc
      limit 1;

      if v_policy_id is not null then
        update public.policies p set
          line = coalesce(p.line, v_pol.line),
          payment_channel = case
            when v_pol.channel is not null and v_pol.channel <> 'unknown'
              and (v_report_kind = 'pending_receipts' or coalesce(p.payment_channel, 'unknown') = 'unknown') then v_pol.channel
            else p.payment_channel
          end
        where p.id = v_policy_id
          and p.agent_id = p_agent
          and (
            (p.line is null and v_pol.line is not null)
            or (v_pol.channel is not null and v_pol.channel <> 'unknown'
              and (v_report_kind = 'pending_receipts' or coalesce(p.payment_channel, 'unknown') = 'unknown')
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
          and public.policy_number_key(ro.renewed_policy_number) = public.policy_number_key(v_pol.policy_number)
          and u.rolled_back_at is null
        order by ro.observed_at desc, ro.id desc
        limit 1;

        v_norm_key := public.search_norm(regexp_replace(trim(v_pol.client_name_key), '\s+', ' ', 'g'));
        v_contact_id := null;
        if position(chr(65533) in v_pol.client_name || v_norm_key) = 0 then
          select c.id into v_contact_id
          from public.contacts c
          where c.agent_id = p_agent
            and public.search_norm(regexp_replace(trim(c.name), '\s+', ' ', 'g')) = v_norm_key
          order by c.created_at asc, c.id asc
          limit 1;
        end if;

        if v_contact_id is null and v_prev_policy_number is not null then
          select pp.contact_id into v_contact_id
          from public.policies p
          join public.policy_people pp
            on pp.agent_id = p.agent_id and pp.policy_id = p.id and pp.role = 'contratante'
          where p.agent_id = p_agent
            and public.insurer_key(p.insurer) = v_insurer_key
            and public.policy_number_key(p.policy_number) = public.policy_number_key(v_prev_policy_number)
          order by p.created_at asc, pp.contact_id asc
          limit 1;
        end if;

        if v_contact_id is null then
          insert into public.contacts (agent_id, name, direct_contact, insurers, lines, data)
          values (
            p_agent, v_pol.client_name, true, array[v_insurer_label],
            case when v_pol.line is not null then array[v_pol.line] else '{}'::text[] end,
            jsonb_build_object('_carrier_upload',
              jsonb_build_object('carrier_upload_id', v_upload_id::text, 'carrier', v_carrier))
          ) returning id into v_contact_id;
          n_new_contacts := n_new_contacts + 1;
        end if;

        insert into public.policies (
          agent_id, vehicle_id, insurer, policy_number, previous_policy_number,
          line, payment_channel, source
        ) values (
          p_agent, null, v_insurer_label, v_pol.policy_number, v_prev_policy_number,
          v_pol.line,
          case when v_pol.channel is not null and v_pol.channel <> 'unknown' then v_pol.channel else null end,
          jsonb_build_object('carrier_upload_id', v_upload_id::text, 'carrier', v_carrier)
        ) returning id into v_policy_id;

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
        upper(public.search_norm(regexp_replace(v_client_name, '\s+', ' ', 'g'))));
      v_line := coalesce(nullif(trim(coalesce(v_item ->> 'line', '')), ''), 'autos');
      v_channel := coalesce(nullif(trim(coalesce(v_item ->> 'channel', '')), ''), 'unknown');
      v_row_extra := case when jsonb_typeof(v_item -> 'extra') = 'object' then v_item -> 'extra' else '{}'::jsonb end;

      insert into public.carrier_renewal_observations (
        upload_id, agent_id, carrier, policy_number, renewed_policy_number,
        policy_version, line, client_name, client_name_key, vehicle_description,
        low_mileage_badge, renewal_status, raw_carrier_status, rejection_reason, start_on, end_on,
        payment_frequency, channel, previous_premium_centavos, new_premium_centavos,
        source_row_number, extra
      ) values (
        v_upload_id, p_agent, v_carrier, v_policy_number,
        nullif(trim(coalesce(v_item ->> 'renewed_policy_number', '')), ''),
        nullif(trim(coalesce(v_item ->> 'policy_version', '')), ''),
        v_line, v_client_name, v_client_name_key,
        nullif(trim(coalesce(v_item ->> 'vehicle_description', '')), ''),
        nullif(trim(coalesce(v_item ->> 'low_mileage_badge', '')), ''),
        trim(coalesce(v_item ->> 'renewal_status', '')),
        nullif(trim(coalesce(v_item ->> 'raw_carrier_status', '')), ''),
        nullif(trim(coalesce(v_item ->> 'rejection_reason', '')), ''),
        nullif(v_item ->> 'start_on', '')::date,
        (v_item ->> 'end_on')::date,
        nullif(trim(coalesce(v_item ->> 'payment_frequency', '')), ''),
        v_channel,
        nullif(v_item ->> 'previous_premium_centavos', '')::bigint,
        nullif(v_item ->> 'new_premium_centavos', '')::bigint,
        (v_item ->> 'source_row_number')::integer,
        v_row_extra
      );
      n_observations := n_observations + 1;
    end loop;

    for v_ren in
      select * from public.carrier_renewal_observations o
      where o.upload_id = v_upload_id
      order by o.source_row_number asc, o.policy_number asc
    loop
      v_premium := case
        when v_ren.previous_premium_centavos is not null
        then round(v_ren.previous_premium_centavos / 100.0, 2) else null end;
      v_extra := case
        when v_ren.renewal_status = 'cancelada_no_renovable' then
          jsonb_strip_nulls(jsonb_build_object(
            'carrier_renewal_status', v_ren.renewal_status,
            'carrier_rejection_reason', v_ren.rejection_reason))
        else '{}'::jsonb end;

      v_policy_id := null;
      select p.id into v_policy_id
      from public.policies p
      where p.agent_id = p_agent
        and public.insurer_key(p.insurer) = v_insurer_key
        and public.policy_number_key(p.policy_number) = public.policy_number_key(v_ren.policy_number)
      order by p.created_at asc, p.id asc
      limit 1;

      if v_policy_id is not null then
        -- Keep observations for preceding terms, without letting them rewrite the policy.
        -- Update only carrier-owned fields; never overwrite policies.observations or contact fields.
        update public.policies p set
          line = coalesce(v_ren.line, p.line),
          payment_channel = case when v_ren.channel <> 'unknown' then v_ren.channel else p.payment_channel end,
          start_on = coalesce(v_ren.start_on, p.start_on),
          end_on = coalesce(v_ren.end_on, p.end_on),
          payment_frequency = coalesce(v_ren.payment_frequency, p.payment_frequency),
          renewal_policy_number = coalesce(v_ren.renewed_policy_number, p.renewal_policy_number),
          total_premium = coalesce(p.total_premium, v_premium),
          extra = case when v_extra <> '{}'::jsonb then p.extra || v_extra else p.extra end
        where p.id = v_policy_id
          and p.agent_id = p_agent
          and (p.end_on is null or v_ren.end_on >= p.end_on)
          and not exists (
            select 1
            from public.carrier_uploads u
            join public.carrier_renewal_observations o
              on o.agent_id = u.agent_id and o.upload_id = u.id
            where u.agent_id = p_agent and u.carrier = v_carrier and u.report_kind = 'renewals'
              and u.rolled_back_at is null
              and coalesce(u.source_as_of, (u.uploaded_at at time zone 'America/Mexico_City')::date) > v_source_as_of
              and o.end_on = v_ren.end_on
              and public.policy_number_key(o.policy_number) = public.policy_number_key(v_ren.policy_number)
          )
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
          and public.policy_number_key(ro.renewed_policy_number) = public.policy_number_key(v_ren.policy_number)
          and u.rolled_back_at is null
        order by ro.observed_at desc, ro.id desc
        limit 1;

        v_norm_key := public.search_norm(regexp_replace(trim(v_ren.client_name_key), '\s+', ' ', 'g'));
        v_contact_id := null;
        if position(chr(65533) in v_ren.client_name || v_norm_key) = 0 then
          select c.id into v_contact_id
          from public.contacts c
          where c.agent_id = p_agent
            and public.search_norm(regexp_replace(trim(c.name), '\s+', ' ', 'g')) = v_norm_key
          order by c.created_at asc, c.id asc
          limit 1;
        end if;

        if v_contact_id is null then
          insert into public.contacts (agent_id, name, direct_contact, insurers, lines, data)
          values (
            p_agent, v_ren.client_name, true, array[v_insurer_label], array[v_ren.line],
            jsonb_build_object('_carrier_upload',
              jsonb_build_object('carrier_upload_id', v_upload_id::text, 'carrier', v_carrier))
          ) returning id into v_contact_id;
          n_new_contacts := n_new_contacts + 1;
        end if;

        insert into public.policies (
          agent_id, vehicle_id, insurer, policy_number, previous_policy_number,
          renewal_policy_number, line, payment_channel, payment_frequency,
          start_on, end_on, total_premium, extra, source
        ) values (
          p_agent, null, v_insurer_label, v_ren.policy_number, v_prev_policy_number,
          v_ren.renewed_policy_number, v_ren.line,
          case when v_ren.channel <> 'unknown' then v_ren.channel else null end,
          v_ren.payment_frequency, v_ren.start_on, v_ren.end_on, v_premium, v_extra,
          jsonb_build_object('carrier_upload_id', v_upload_id::text, 'carrier', v_carrier)
        ) returning id into v_policy_id;

        insert into public.policy_people (agent_id, policy_id, contact_id, role)
        values (p_agent, v_policy_id, v_contact_id, 'contratante');
        n_new_policies := n_new_policies + 1;
      end if;

      if v_ren.renewed_policy_number is not null then
        update public.policies p set previous_policy_number = v_ren.policy_number
        where p.agent_id = p_agent
          and public.insurer_key(p.insurer) = v_insurer_key
          and public.policy_number_key(p.policy_number) = public.policy_number_key(v_ren.renewed_policy_number)
          and p.previous_policy_number is null;
      end if;
    end loop;

  elsif v_report_kind = 'issued_policies' then
    for v_item in select * from jsonb_array_elements(v_rows) loop
      v_client_name := trim(coalesce(v_item ->> 'client_name', ''));
      v_client_name_key := coalesce(
        nullif(trim(coalesce(v_item ->> 'client_name_key', '')), ''),
        upper(public.search_norm(regexp_replace(v_client_name, '\s+', ' ', 'g'))));
      v_row_extra := case when jsonb_typeof(v_item -> 'extra') = 'object' then v_item -> 'extra' else '{}'::jsonb end;

      insert into public.carrier_policy_observations (
        upload_id, agent_id, carrier, report_kind, policy_number, client_name, client_name_key,
        premium_centavos, currency, extra, source_row_number
      ) values (
        v_upload_id, p_agent, v_carrier, v_report_kind,
        trim(coalesce(v_item ->> 'policy_number', '')), v_client_name, v_client_name_key,
        nullif(v_item ->> 'premium_centavos', '')::bigint,
        coalesce(nullif(trim(coalesce(v_item ->> 'currency', '')), ''), 'MXN'),
        v_row_extra || jsonb_strip_nulls(jsonb_build_object(
          'endorsement', nullif(trim(coalesce(v_item ->> 'endorsement', '')), ''),
          'line', nullif(trim(coalesce(v_item ->> 'line', '')), ''),
          'issued_on', nullif(v_item ->> 'issued_on', ''),
          'start_on', nullif(v_item ->> 'start_on', ''))),
        (v_item ->> 'source_row_number')::integer
      );
      n_observations := n_observations + 1;
    end loop;

    -- One row per policy drives policies: the latest base row, else the latest endorsement.
    -- An endorsement's dates and premium belong to the endorsement, not the policy, so a policy
    -- seen only through endorsements gets name, number and line only.
    for v_iss in
      select distinct on (public.policy_number_key(o.policy_number))
        o.policy_number, o.client_name, o.client_name_key, b.is_base,
        o.extra ->> 'line' as line,
        case when b.is_base then (o.extra ->> 'issued_on')::date end as issued_on,
        case when b.is_base then (o.extra ->> 'start_on')::date end as start_on,
        case when not b.is_base or coalesce(o.premium_centavos, 0) = 0 then null
          else round(o.premium_centavos / 100.0, 2) end as total_premium
      from public.carrier_policy_observations o
      cross join lateral (
        select coalesce(o.extra ->> 'endorsement' ~ '^0+$', false) as is_base
      ) b
      where o.upload_id = v_upload_id
      order by public.policy_number_key(o.policy_number), b.is_base desc,
        (o.extra ->> 'issued_on')::date desc nulls last, o.source_row_number desc
    loop
      v_policy_id := null;
      select p.id into v_policy_id
      from public.policies p
      where p.agent_id = p_agent
        and public.insurer_key(p.insurer) = v_insurer_key
        and public.policy_number_key(p.policy_number) = public.policy_number_key(v_iss.policy_number)
      order by p.created_at asc, p.id asc
      limit 1;

      if v_policy_id is not null and not v_iss.is_base then
        null; -- Endorsements never change a policy that already exists.
      elsif v_policy_id is not null then
        -- Fill only what is empty; never overwrite what the agent or another report already set.
        update public.policies p set
          issued_on = coalesce(p.issued_on, v_iss.issued_on),
          start_on = coalesce(p.start_on, v_iss.start_on),
          total_premium = coalesce(p.total_premium, v_iss.total_premium),
          line = coalesce(p.line, v_iss.line)
        where p.id = v_policy_id
          and p.agent_id = p_agent
          and (
            (p.issued_on is null and v_iss.issued_on is not null)
            or (p.start_on is null and v_iss.start_on is not null)
            or (p.total_premium is null and v_iss.total_premium is not null)
            or (p.line is null and v_iss.line is not null)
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
          and public.policy_number_key(ro.renewed_policy_number) = public.policy_number_key(v_iss.policy_number)
          and u.rolled_back_at is null
        order by ro.observed_at desc, ro.id desc
        limit 1;

        v_norm_key := public.search_norm(regexp_replace(trim(v_iss.client_name_key), '\s+', ' ', 'g'));
        v_contact_id := null;
        if position(chr(65533) in v_iss.client_name || v_norm_key) = 0 then
          select c.id into v_contact_id
          from public.contacts c
          where c.agent_id = p_agent
            and public.search_norm(regexp_replace(trim(c.name), '\s+', ' ', 'g')) = v_norm_key
          order by c.created_at asc, c.id asc
          limit 1;
        end if;

        if v_contact_id is null and v_prev_policy_number is not null then
          select pp.contact_id into v_contact_id
          from public.policies p
          join public.policy_people pp
            on pp.agent_id = p.agent_id and pp.policy_id = p.id and pp.role = 'contratante'
          where p.agent_id = p_agent
            and public.insurer_key(p.insurer) = v_insurer_key
            and public.policy_number_key(p.policy_number) = public.policy_number_key(v_prev_policy_number)
          order by p.created_at asc, pp.contact_id asc
          limit 1;
        end if;

        if v_contact_id is null then
          insert into public.contacts (agent_id, name, direct_contact, insurers, lines, data)
          values (
            p_agent, v_iss.client_name, true, array[v_insurer_label],
            case when v_iss.line is not null then array[v_iss.line] else '{}'::text[] end,
            jsonb_build_object('_carrier_upload',
              jsonb_build_object('carrier_upload_id', v_upload_id::text, 'carrier', v_carrier))
          ) returning id into v_contact_id;
          n_new_contacts := n_new_contacts + 1;
        end if;

        insert into public.policies (
          agent_id, vehicle_id, insurer, policy_number, previous_policy_number,
          line, issued_on, start_on, total_premium, source
        ) values (
          p_agent, null, v_insurer_label, v_iss.policy_number, v_prev_policy_number,
          v_iss.line, v_iss.issued_on, v_iss.start_on, v_iss.total_premium,
          jsonb_build_object('carrier_upload_id', v_upload_id::text, 'carrier', v_carrier)
        ) returning id into v_policy_id;

        insert into public.policy_people (agent_id, policy_id, contact_id, role)
        values (p_agent, v_policy_id, v_contact_id, 'contratante');
        n_new_policies := n_new_policies + 1;
      end if;
    end loop;

  else
    -- policy_cancellations: observations only. policies and contacts are never touched.
    for v_item in select * from jsonb_array_elements(v_rows) loop
      v_client_name := trim(coalesce(v_item ->> 'client_name', ''));
      v_client_name_key := coalesce(
        nullif(trim(coalesce(v_item ->> 'client_name_key', '')), ''),
        upper(public.search_norm(regexp_replace(v_client_name, '\s+', ' ', 'g'))));
      v_row_extra := case when jsonb_typeof(v_item -> 'extra') = 'object' then v_item -> 'extra' else '{}'::jsonb end;

      insert into public.carrier_policy_observations (
        upload_id, agent_id, carrier, report_kind, policy_number, client_name, client_name_key,
        cancelled_on, cause_code, cause_text, premium_centavos, currency, payment_frequency,
        extra, source_row_number
      ) values (
        v_upload_id, p_agent, v_carrier, v_report_kind,
        trim(coalesce(v_item ->> 'policy_number', '')), v_client_name, v_client_name_key,
        nullif(v_item ->> 'cancelled_on', '')::date,
        nullif(trim(coalesce(v_item ->> 'cause_code', '')), ''),
        nullif(trim(coalesce(v_item ->> 'cause_text', '')), ''),
        nullif(v_item ->> 'premium_centavos', '')::bigint,
        coalesce(nullif(trim(coalesce(v_item ->> 'currency', '')), ''), 'MXN'),
        nullif(trim(coalesce(v_item ->> 'payment_frequency', '')), ''),
        v_row_extra,
        (v_item ->> 'source_row_number')::integer
      );
      n_observations := n_observations + 1;
    end loop;
  end if;

  update public.carrier_uploads
  set counts = v_counts || jsonb_build_object(
    'observations', n_observations, 'new_contacts', n_new_contacts,
    'new_policies', n_new_policies, 'updated_policies', n_updated_policies)
  where id = v_upload_id;

  return jsonb_build_object(
    'already_imported', false,
    'upload_id', v_upload_id,
    'counts', jsonb_build_object(
      'observations', n_observations, 'new_contacts', n_new_contacts,
      'new_policies', n_new_policies, 'updated_policies', n_updated_policies));
end $$;
