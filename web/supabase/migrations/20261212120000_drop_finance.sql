-- Finanzas goes away (Carlos, 2026-12-12: "borra toda la seccion de finanzas").
-- Removes the receipt and commission-deposit tables, their save function and the forecast date,
-- and the rollback guard that looked at them. Past field_changes rows stay as history.

drop function if exists public.save_policy_finance(uuid, uuid, uuid, text, jsonb);

create or replace function public.rollback_carrier_upload(p_agent uuid, p_actor uuid, p_upload_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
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
end $function$;

drop table public.policy_receipts;
drop table public.policy_commission_deposits;
alter table public.policies drop column commission_expected_on;
