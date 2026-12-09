-- The people list shows the person's relationship based on their policies as contractor.
create function public.refresh_client_stage(p_agent uuid, p_contact uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
declare
  v_stage public.client_type;
begin
  -- Serialize simultaneous policy changes affecting the same person before reading coverage.
  perform 1 from public.contacts where agent_id = p_agent and id = p_contact for no key update;
  if not found then return; end if;

  select case
    when coalesce(bool_or(not p.cancelled
      and p.end_on >= (now() at time zone 'America/Mexico_City')::date
      and p.cancel_ot is null and p.cancel_date is null), false) then 'cliente'
    when count(*) > 0 then 'antiguo_cliente'
    else 'prospecto'
  end::public.client_type into v_stage
  from public.policy_people pp
  join public.policies p on (p.agent_id, p.id) = (pp.agent_id, pp.policy_id)
  where pp.agent_id = p_agent and pp.contact_id = p_contact and pp.role = 'contratante';

  update public.contacts set client_type = v_stage
  where agent_id = p_agent and id = p_contact and client_type is distinct from v_stage;
end;
$$;

create function public.client_stage_on_people() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.role = 'contratante' then
      -- Coordinate with a concurrent update to a policy that has not seen the new link yet.
      perform 1 from public.policies where (agent_id, id) = (new.agent_id, new.policy_id)
        for no key update;
      perform public.refresh_client_stage(new.agent_id, new.contact_id);
    end if;
  elsif tg_op = 'DELETE' then
    if old.role = 'contratante' then
      perform public.refresh_client_stage(old.agent_id, old.contact_id);
    end if;
  else
    if new.role = 'contratante' then
      perform 1 from public.policies where (agent_id, id) = (new.agent_id, new.policy_id)
        for no key update;
    end if;
    perform public.refresh_client_stage(person.agent_id, person.contact_id)
    from (
      select old.agent_id, old.contact_id where old.role = 'contratante'
      union
      select new.agent_id, new.contact_id where new.role = 'contratante'
    ) person order by person.agent_id, person.contact_id;
  end if;
  return null;
end;
$$;
create trigger policy_people_client_stage after insert or update or delete on public.policy_people
  for each row execute function public.client_stage_on_people();

create function public.client_stage_on_policy() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  perform public.refresh_client_stage(pp.agent_id, pp.contact_id)
  from public.policy_people pp
  where (pp.agent_id, pp.policy_id) = (new.agent_id, new.id) and pp.role = 'contratante'
  order by pp.contact_id;
  return null;
end;
$$;
create trigger policies_client_stage
  after update of start_on, end_on, cancelled, cancel_ot, cancel_date on public.policies
  for each row execute function public.client_stage_on_policy();

revoke execute on function public.refresh_client_stage(uuid, uuid),
  public.client_stage_on_people(), public.client_stage_on_policy() from public, anon, authenticated;

-- Midnight in Mexico City. A newer policy can keep the same person a client.
create extension if not exists pg_cron;
select cron.schedule('client-stages', '0 6 * * *', $$
  select public.refresh_client_stage(c.agent_id, c.id)
  from public.contacts c where c.client_type = 'cliente'
  order by c.agent_id, c.id
$$);

-- Reconcile existing contacts, including legacy stages assigned by hand.
select public.refresh_client_stage(c.agent_id, c.id)
from public.contacts c
where c.client_type <> 'prospecto' or exists (
  select 1 from public.policy_people pp
  where (pp.agent_id, pp.contact_id) = (c.agent_id, c.id) and pp.role = 'contratante'
)
order by c.agent_id, c.id;
