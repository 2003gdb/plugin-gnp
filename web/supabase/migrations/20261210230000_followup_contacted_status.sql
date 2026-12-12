-- Explicit follow-up status for CRM Contactados (2026-12-10).
-- Existing rows default to 'atendido' so cases currently in Atendidos remain Atendidos.
-- 'contactado' stays visible without a fixed snooze expiration until marked 'atendido'
-- or resolved by a carrier report.

alter table public.client_followups
  add column status text not null default 'atendido'
    check (status in ('contactado', 'atendido')),
  add column resolved_at timestamptz,
  alter column snooze_until drop not null;

create index client_followups_status_idx
  on public.client_followups (agent_id, status)
  where undone_at is null;

create function public.set_client_followup_status(
  p_agent uuid,
  p_actor uuid,
  p_contact_id uuid,
  p_policy_id uuid,
  p_item_key text,
  p_reason text,
  p_status text,
  p_note text default null
) returns jsonb
  language plpgsql security definer set search_path = ''
as $$
declare
  v_key text := trim(coalesce(p_item_key, ''));
  v_reason text := trim(coalesce(p_reason, ''));
  v_status text := trim(coalesce(p_status, ''));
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

  if v_status not in ('pendiente', 'contactado', 'atendido') then
    raise exception 'invalid status' using errcode = '22023';
  end if;

  if v_status = 'pendiente' then
    update public.client_followups
    set undone_at = now(),
        resolved_at = null,
        updated_at = now()
    where agent_id = p_agent
      and item_key = v_key
    returning * into v_row;

    return jsonb_build_object(
      'ok', true,
      'status', 'pendiente',
      'followup_id', v_row.id,
      'item_key', v_key,
      'contacted_at', null,
      'resolved_at', null,
      'snooze_until', null,
      'undone_at', v_row.undone_at
    );
  end if;

  if v_reason = '' then
    raise exception 'reason is required' using errcode = '22023';
  end if;

  if v_status = 'contactado' then
    insert into public.client_followups (
      agent_id, contact_id, policy_id, item_key, reason,
      status, contacted_at, resolved_at, snooze_until, note, undone_at, updated_at
    ) values (
      p_agent, p_contact_id, p_policy_id, v_key, v_reason,
      'contactado', now(), null, null, p_note, null, now()
    )
    on conflict (agent_id, item_key) do update set
      contact_id = excluded.contact_id,
      policy_id = excluded.policy_id,
      reason = excluded.reason,
      status = 'contactado',
      contacted_at = now(),
      resolved_at = null,
      snooze_until = null,
      note = coalesce(excluded.note, public.client_followups.note),
      undone_at = null,
      updated_at = now()
    returning * into v_row;

    return jsonb_build_object(
      'ok', true,
      'status', 'contactado',
      'followup_id', v_row.id,
      'item_key', v_row.item_key,
      'contacted_at', v_row.contacted_at,
      'resolved_at', v_row.resolved_at,
      'snooze_until', v_row.snooze_until,
      'undone_at', v_row.undone_at
    );
  end if;

  insert into public.client_followups (
    agent_id, contact_id, policy_id, item_key, reason,
    status, contacted_at, resolved_at, snooze_until, note, undone_at, updated_at
  ) values (
    p_agent, p_contact_id, p_policy_id, v_key, v_reason,
    'atendido', now(), now(), null, p_note, null, now()
  )
  on conflict (agent_id, item_key) do update set
    contact_id = excluded.contact_id,
    policy_id = excluded.policy_id,
    reason = excluded.reason,
    status = 'atendido',
    contacted_at = case
      when public.client_followups.undone_at is null then public.client_followups.contacted_at
      else now()
    end,
    resolved_at = now(),
    snooze_until = null,
    note = coalesce(excluded.note, public.client_followups.note),
    undone_at = null,
    updated_at = now()
  returning * into v_row;

  return jsonb_build_object(
    'ok', true,
    'status', 'atendido',
    'followup_id', v_row.id,
    'item_key', v_row.item_key,
    'contacted_at', v_row.contacted_at,
    'resolved_at', v_row.resolved_at,
    'snooze_until', v_row.snooze_until,
    'undone_at', v_row.undone_at
  );
end $$;

revoke execute on function
  public.set_client_followup_status(uuid, uuid, uuid, uuid, text, text, text, text)
  from public, anon, authenticated;

grant execute on function
  public.set_client_followup_status(uuid, uuid, uuid, uuid, text, text, text, text)
  to service_role;
