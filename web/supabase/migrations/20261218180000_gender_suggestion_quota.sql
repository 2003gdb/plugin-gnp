-- One row per agent, shared by all instances. The counter holds no names or suggestions.
create schema crm_gender;
revoke all on schema crm_gender from public, anon, authenticated;
create table crm_gender.daily_quota (
  agent_id uuid primary key references public.agents(id) on delete cascade,
  day_utc date not null,
  used integer not null check (used between 1 and 30)
);
revoke all on table crm_gender.daily_quota from public, anon, authenticated;

create function public.claim_gender_suggestion(p_agent uuid) returns boolean
language sql security definer set search_path = '' as $$
  with claimed as (
    insert into crm_gender.daily_quota as q (agent_id, day_utc, used)
    values (p_agent, (statement_timestamp() at time zone 'UTC')::date, 1)
    on conflict (agent_id) do update
      set day_utc = excluded.day_utc,
          used = case when q.day_utc < excluded.day_utc then 1 else q.used + 1 end
      where q.day_utc < excluded.day_utc or (q.day_utc = excluded.day_utc and q.used < 30)
    returning 1
  )
  select exists(select from claimed);
$$;
revoke all on function public.claim_gender_suggestion(uuid) from public, anon, authenticated;
grant execute on function public.claim_gender_suggestion(uuid) to service_role;
