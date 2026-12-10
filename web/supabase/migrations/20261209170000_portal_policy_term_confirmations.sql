-- Only an explicit CRM review of the issued term may make it available to the motor.
-- History survives policy removal; the writer checks ownership and the projection joins live rows.
create table public.policy_term_confirmations (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null,
  policy_id uuid not null,
  insurer text not null,
  policy_number text not null,
  issued_on date not null,
  start_on date not null,
  end_on date not null check (end_on >= start_on),
  evidence_ref text not null check (length(btrim(evidence_ref)) between 1 and 256),
  confirmed_by uuid not null,
  confirmed_at timestamptz not null default clock_timestamp(),
  invalidated_at timestamptz check (invalidated_at >= confirmed_at)
);

create unique index policy_term_confirmations_current_idx
  on public.policy_term_confirmations (agent_id, policy_id) where invalidated_at is null;
create index policy_term_confirmations_closed_idx
  on public.policy_term_confirmations (agent_id, policy_id, invalidated_at)
  where invalidated_at is not null;

alter table public.policy_term_confirmations enable row level security;
revoke all on public.policy_term_confirmations
  from public, anon, authenticated, service_role;

-- The CRM supplies tenant and actor from its verified write session, as for its other service RPCs.
create function public.confirm_policy_term(
  p_agent uuid,
  p_actor uuid,
  p_policy uuid,
  p_expected_updated_at timestamptz,
  p_evidence_ref text
) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  current_policy public.policies%rowtype;
  review_evidence text := nullif(btrim(p_evidence_ref), '');
  confirmation_id uuid;
  reviewed_at timestamptz;
  replaced_at timestamptz;
begin
  select p.* into current_policy from public.policies p
    where p.agent_id = p_agent and p.id = p_policy for update;
  if not found then return null; end if;

  if p_actor is null or review_evidence is null or length(review_evidence) > 256
    or p_expected_updated_at is null or current_policy.updated_at <> p_expected_updated_at
    or nullif(btrim(current_policy.policy_number), '') is null
    or current_policy.issued_on is null or current_policy.start_on is null
    or current_policy.end_on is null or current_policy.end_on < current_policy.start_on
    or current_policy.cancelled or current_policy.cancel_date is not null
    or nullif(btrim(current_policy.cancel_ot), '') is not null
  then
    return null;
  end if;

  select c.id into confirmation_id from public.policy_term_confirmations c
    where c.agent_id = p_agent and c.policy_id = p_policy and c.invalidated_at is null
      and c.evidence_ref = review_evidence and c.confirmed_by = p_actor;
  if found then return confirmation_id; end if;

  -- The statement may have started before another transaction's review took the policy lock.
  reviewed_at := greatest(
    clock_timestamp(),
    (select max(c.invalidated_at) from public.policy_term_confirmations c
      where c.agent_id = p_agent and c.policy_id = p_policy and c.invalidated_at is not null)
  );
  update public.policy_term_confirmations c
    set invalidated_at = greatest(reviewed_at, c.confirmed_at)
    where c.agent_id = p_agent and c.policy_id = p_policy and c.invalidated_at is null
    returning c.invalidated_at into replaced_at;

  insert into public.policy_term_confirmations (
    agent_id, policy_id, insurer, policy_number, issued_on, start_on, end_on, evidence_ref, confirmed_by,
    confirmed_at
  ) values (
    p_agent, p_policy, current_policy.insurer, current_policy.policy_number, current_policy.issued_on,
    current_policy.start_on, current_policy.end_on, review_evidence, p_actor, coalesce(replaced_at, reviewed_at)
  )
  returning id into confirmation_id;
  return confirmation_id;
end
$$;
revoke execute on function public.confirm_policy_term(uuid, uuid, uuid, timestamptz, text)
  from public, anon, authenticated, service_role;
grant execute on function public.confirm_policy_term(uuid, uuid, uuid, timestamptz, text) to service_role;

create function public.invalidate_policy_term_confirmation() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  changed_at timestamptz := clock_timestamp();
begin
  update public.policy_term_confirmations c set invalidated_at = greatest(changed_at, c.confirmed_at)
    where c.agent_id = old.agent_id and c.policy_id = old.id and c.invalidated_at is null;
  return null;
end
$$;
revoke execute on function public.invalidate_policy_term_confirmation()
  from public, anon, authenticated, service_role;

create trigger policy_term_confirmation_changed after update on public.policies
  for each row when (
    (old.agent_id, old.id, old.insurer, old.policy_number, old.issued_on, old.start_on, old.end_on,
      old.cancelled, old.cancel_date, old.cancel_ot) is distinct from
    (new.agent_id, new.id, new.insurer, new.policy_number, new.issued_on, new.start_on, new.end_on,
      new.cancelled, new.cancel_date, new.cancel_ot)
  ) execute function public.invalidate_policy_term_confirmation();

create trigger policy_term_confirmation_removed after delete on public.policies
  for each row execute function public.invalidate_policy_term_confirmation();
