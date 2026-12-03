alter table public.policies add column commission_expected_on date;

create table public.policy_receipts (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null,
  policy_id uuid not null,
  number integer not null check (number > 0),
  amount numeric(14, 2) not null check (amount > 0),
  due_on date not null,
  paid_amount numeric(14, 2) not null default 0 check (paid_amount between 0 and amount),
  payment_method text check (length(trim(payment_method)) between 1 and 60),
  unique (agent_id, policy_id, number),
  foreign key (agent_id, policy_id) references public.policies (agent_id, id) on delete cascade
);

create table public.policy_commission_deposits (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null,
  policy_id uuid not null,
  amount numeric(14, 2) not null check (amount > 0),
  deposited_on date not null,
  foreign key (agent_id, policy_id) references public.policies (agent_id, id) on delete cascade
);

create index policy_commission_deposits_policy_idx
  on public.policy_commission_deposits (agent_id, policy_id);

alter table public.policy_receipts enable row level security;
alter table public.policy_commission_deposits enable row level security;

create policy "own policy receipts" on public.policy_receipts for select to authenticated
  using (agent_id = (select auth.uid()));
create policy "own policy commission deposits" on public.policy_commission_deposits for select to authenticated
  using (agent_id = (select auth.uid()));

revoke all on public.policy_receipts, public.policy_commission_deposits from anon, authenticated;
grant select on public.policy_receipts, public.policy_commission_deposits to authenticated;
grant select, insert, update on public.policy_receipts, public.policy_commission_deposits to service_role;

create function public.save_policy_finance(
  p_agent uuid, p_actor uuid, p_policy uuid, p_kind text, p_value jsonb
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_old jsonb;
  v_new jsonb;
begin
  perform 1 from public.policies
    where agent_id = p_agent and id = p_policy for update;
  if not found then raise exception 'unknown policy'; end if;
  perform set_config('app.actor', p_actor::text, true);

  if p_kind = 'forecast' then
    update public.policies set commission_expected_on = (p_value ->> 'date')::date
      where agent_id = p_agent and id = p_policy
        and commission_expected_on is distinct from (p_value ->> 'date')::date;
    return;
  end if;

  v_id := (p_value ->> 'id')::uuid;
  if p_kind = 'receipt' then
    select to_jsonb(r) into v_old from public.policy_receipts r
      where r.agent_id = p_agent and r.policy_id = p_policy and r.id = v_id;
    insert into public.policy_receipts as r
      (agent_id, policy_id, id, number, amount, due_on, paid_amount, payment_method)
    values (p_agent, p_policy, v_id, (p_value ->> 'number')::integer,
      (p_value ->> 'amount')::numeric, (p_value ->> 'due_on')::date,
      (p_value ->> 'paid_amount')::numeric, nullif(p_value ->> 'payment_method', ''))
    on conflict (id) do update set number = excluded.number, amount = excluded.amount,
      due_on = excluded.due_on, paid_amount = excluded.paid_amount, payment_method = excluded.payment_method
    where r.agent_id = p_agent and r.policy_id = p_policy
    returning to_jsonb(r) into v_new;
  elsif p_kind = 'deposit' then
    select to_jsonb(d) into v_old from public.policy_commission_deposits d
      where d.agent_id = p_agent and d.policy_id = p_policy and d.id = v_id;
    insert into public.policy_commission_deposits as d (agent_id, policy_id, id, amount, deposited_on)
    values (p_agent, p_policy, v_id, (p_value ->> 'amount')::numeric, (p_value ->> 'deposited_on')::date)
    on conflict (id) do update set amount = excluded.amount, deposited_on = excluded.deposited_on
    where d.agent_id = p_agent and d.policy_id = p_policy
    returning to_jsonb(d) into v_new;
  else
    raise exception 'unknown finance operation';
  end if;

  if v_new is null then raise exception 'record belongs to another policy'; end if;
  if v_old is distinct from v_new then
    insert into public.field_changes (agent_id, entity, entity_id, field, old_value, new_value, changed_by)
    values (p_agent, 'policy', p_policy, p_kind, v_old, v_new, p_actor);
  end if;
end;
$$;
revoke execute on function public.save_policy_finance(uuid, uuid, uuid, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.save_policy_finance(uuid, uuid, uuid, text, jsonb) to service_role;
