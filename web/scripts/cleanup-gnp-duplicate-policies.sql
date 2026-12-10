begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- Scope this one-time repair to César. The execution transaction uses the same import lock.
create temporary table repair_scope on commit drop as
select a.id from public.agents a
where (a.name ilike '%cesar%' or a.name ilike '%césar%')
  and exists (
    select 1 from public.policies p where p.agent_id = a.id
      and lower(btrim(p.insurer)) = 'gnp'
      and btrim(p.policy_number) ~ '^[0-9]+$'
    group by public.gnp_policy_number_key(p.policy_number)
    having count(*) > 1
  );

do $$
declare
  agent uuid;
begin
  select id into strict agent from repair_scope;
  perform pg_advisory_xact_lock(hashtext('carrier_upload:' || agent::text));
end;
$$;

-- Keep the candidate set and its related records stable through review and deletion.
lock table public.policies, public.policy_people, public.policy_receipts,
  public.policy_commission_deposits, public.client_followups,
  public.policy_term_confirmations, public.policy_case_links,
  public.carrier_uploads, public.carrier_receipt_observations,
  public.carrier_renewal_observations in share row exclusive mode;

create temporary table repair_pairs on commit drop as
with referenced as (
  select o.agent_id, o.policy_number from public.carrier_receipt_observations o
    join public.carrier_uploads u on u.id = o.upload_id
    where o.carrier = 'gnp' and u.rolled_back_at is null
  union
  select o.agent_id, o.policy_number from public.carrier_renewal_observations o
    join public.carrier_uploads u on u.id = o.upload_id
    where o.carrier = 'gnp' and u.rolled_back_at is null
), numbered as (
  select p.*, public.gnp_policy_number_key(p.policy_number) as number_key,
    exists (select 1 from referenced r
      where r.agent_id = p.agent_id and r.policy_number = p.policy_number) as has_report,
    (select array_agg(pp.contact_id order by pp.contact_id) from public.policy_people pp
      where pp.agent_id = p.agent_id and pp.policy_id = p.id and pp.role = 'contratante') as owners
  from public.policies p join repair_scope s on s.id = p.agent_id
  where lower(btrim(p.insurer)) = 'gnp' and btrim(p.policy_number) ~ '^[0-9]+$'
), ranked as (
  select *, count(*) over (partition by number_key) as group_size,
    row_number() over (partition by number_key order by
      (source ->> 'carrier_upload_id' is null) desc,
      (select count(*) from jsonb_each(to_jsonb(numbered)) f
        where f.value not in ('null', '""', '[]', '{}')) desc,
      created_at, id) as position
  from numbered
)
select k.agent_id, k.id as keep_id, d.id as drop_id,
  case
    when k.group_size <> 2 then 'más de dos pólizas'
    when cardinality(k.owners) is distinct from 1 or k.owners is distinct from d.owners
      then 'contratantes distintos o faltantes'
    when k.policy_number <> d.policy_number and k.has_report and d.has_report
      then 'reportes usan las dos variantes'
    when fields.conflicts is not null then 'campos distintos: ' || fields.conflicts
    when exists (select 1 from public.policy_term_confirmations c
      where c.agent_id = k.agent_id and (c.policy_id = d.id or (d.has_report and not k.has_report and c.policy_id = k.id)))
      or exists (select 1 from public.policy_case_links c
        where c.agent_id = k.agent_id and (c.policy_id = d.id or (d.has_report and not k.has_report and c.policy_id = k.id))) then 'confirmación o caso vinculado'
    when exists (
      select 1 from public.policy_receipts kr
      join public.policy_receipts dr on dr.agent_id = kr.agent_id and dr.number = kr.number
      where kr.agent_id = k.agent_id and kr.policy_id = k.id and dr.policy_id = d.id
    ) then 'recibos con el mismo número'
    when exists (
      select 1 from public.policy_commission_deposits kd
      join public.policy_commission_deposits dd on dd.agent_id = kd.agent_id
        and dd.amount = kd.amount and dd.deposited_on = kd.deposited_on
      where kd.agent_id = k.agent_id and kd.policy_id = k.id and dd.policy_id = d.id
    ) then 'abonos con la misma fecha y monto'
    when exists (select 1 from public.client_followups f
      where f.agent_id = k.agent_id and (
        f.policy_id = d.id or (
          d.has_report and not k.has_report and f.policy_id = k.id
          and (f.reason <> 'renovacion'
            or split_part(f.item_key, ':', 1) <> 'renovacion'
            or split_part(f.item_key, ':', 2) <> k.policy_number
            or exists (
              select 1 from public.client_followups other
              where other.agent_id = k.agent_id
                and other.item_key = regexp_replace(f.item_key, '^renovacion:[0-9]+:', 'renovacion:' || d.policy_number || ':')
            ))
        )
      )) then 'seguimiento vinculado'
  end as reason,
  k.policy_number as old_policy_number,
  fields.patch || case when d.has_report and not k.has_report
    then jsonb_build_object('policy_number', d.policy_number) else '{}'::jsonb end as patch,
  jsonb_build_object(
    'policy', (select to_jsonb(p) from public.policies p where p.id = d.id),
    'people', (select jsonb_agg(to_jsonb(pp)) from public.policy_people pp
      where pp.agent_id = d.agent_id and pp.policy_id = d.id),
    'receipt_ids', (select jsonb_agg(r.id) from public.policy_receipts r
      where r.agent_id = d.agent_id and r.policy_id = d.id),
    'deposit_ids', (select jsonb_agg(c.id) from public.policy_commission_deposits c
      where c.agent_id = d.agent_id and c.policy_id = d.id),
    'followups_before', (select jsonb_agg(to_jsonb(f)) from public.client_followups f
      where d.has_report and not k.has_report and f.agent_id = k.agent_id and f.policy_id = k.id),
    'history_ids', (select jsonb_agg(f.id) from public.field_changes f
      where f.agent_id = d.agent_id and f.entity = 'policy' and f.entity_id = d.id)
  ) as removed_policy
from ranked k join ranked d on d.number_key = k.number_key and d.position = 2
cross join lateral (
  select string_agg(df.key, ', ' order by df.key) filter (
      where kf.value not in ('null', '""', '[]', '{}') and df.value <> kf.value
    ) as conflicts,
    coalesce(jsonb_object_agg(df.key, df.value) filter (
      where kf.value in ('null', '""', '[]', '{}')
    ), '{}') as patch
  from jsonb_each(to_jsonb(d)) df
  join jsonb_each(to_jsonb(k)) kf on kf.key = df.key
  where df.key not in ('id', 'agent_id', 'policy_number', 'insurer', 'source',
    'created_at', 'updated_at', 'owners', 'has_report', 'number_key', 'group_size', 'position')
    and df.value not in ('null', '""', '[]', '{}')
    and not (df.key = 'payment_frequency' and
      lower(btrim(df.value #>> '{}')) is not distinct from lower(btrim(kf.value #>> '{}')))
    and not (df.key in ('previous_policy_number', 'renewal_policy_number')
      and public.gnp_policy_number_key(df.value #>> '{}')
        is not distinct from public.gnp_policy_number_key(kf.value #>> '{}'))
) fields
where k.position = 1;

do $$
declare
  pair record;
  assignments text;
begin
  for pair in select * from repair_pairs where reason is null loop
    select string_agg(format('%1$I = (jsonb_populate_record(null::public.policies, $1)).%1$I', key), ', ')
    into assignments from jsonb_object_keys(pair.patch) as key;
    if assignments is not null then
      execute 'update public.policies set ' || assignments || ' where agent_id = $2 and id = $3'
        using pair.patch, pair.agent_id, pair.keep_id;
    else
      -- Keep rollback_carrier_upload from treating the merged row as untouched.
      update public.policies set updated_at = now() where agent_id = pair.agent_id and id = pair.keep_id;
    end if;

    insert into public.policy_people (agent_id, policy_id, contact_id, role)
      select agent_id, pair.keep_id, contact_id, role from public.policy_people
      where agent_id = pair.agent_id and policy_id = pair.drop_id
      on conflict (policy_id, contact_id, role) do nothing;
    update public.policy_receipts set policy_id = pair.keep_id
      where agent_id = pair.agent_id and policy_id = pair.drop_id;
    update public.policy_commission_deposits set policy_id = pair.keep_id
      where agent_id = pair.agent_id and policy_id = pair.drop_id;
    if pair.patch ? 'policy_number' then
      update public.client_followups
        set item_key = regexp_replace(item_key, '^renovacion:[0-9]+:',
          'renovacion:' || (pair.patch ->> 'policy_number') || ':')
        where agent_id = pair.agent_id and policy_id = pair.keep_id
          and reason = 'renovacion' and split_part(item_key, ':', 2) = pair.old_policy_number;
    end if;
    update public.field_changes set entity_id = pair.keep_id
      where agent_id = pair.agent_id and entity = 'policy' and entity_id = pair.drop_id;

    insert into public.field_changes (agent_id, entity, entity_id, field, old_value, new_value)
      values (pair.agent_id, 'policy', pair.keep_id, 'Póliza fusionada', pair.removed_policy,
        jsonb_build_object('id', pair.keep_id));
    delete from public.policies where agent_id = pair.agent_id and id = pair.drop_id;
  end loop;
end;
$$;

select coalesce(reason, 'fusión') as result, count(*) as groups
from repair_pairs group by 1 order by 2 desc, 1;

-- Review the result before replacing ROLLBACK with COMMIT.
rollback;
