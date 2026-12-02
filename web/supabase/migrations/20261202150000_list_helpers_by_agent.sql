-- The admin "ver como" shows the same clients list as the agent, read with the service key (no RLS). The
-- two list helpers now take the agent explicitly. For a signed-in agent they still run as the caller, so
-- RLS keeps them to the agent's own rows whatever id is passed.

drop function public.agent_portfolio_matches(text);
create function public.agent_portfolio_matches(p_pattern text, p_agent uuid) returns setof uuid
  language sql stable security invoker set search_path = ''
as $$
  select v.contact_id from public.vehicles v
  where v.agent_id = p_agent
    and v.contact_id is not null
    and lower(coalesce(v.vin, '') || ' ' || replace(coalesce(v.plates, ''), '-', '')) like p_pattern
  union
  select pp.contact_id from public.policy_people pp
  join public.policies p on p.id = pp.policy_id
  where pp.agent_id = p_agent
    and lower(coalesce(p.policy_number, '')) like p_pattern
  limit 200
$$;
revoke execute on function public.agent_portfolio_matches(text, uuid) from public, anon;
grant execute on function public.agent_portfolio_matches(text, uuid) to authenticated, service_role;

drop function public.agent_insurers();
create function public.agent_insurers(p_agent uuid) returns setof text
  language sql stable security invoker set search_path = ''
as $$
  select distinct i from public.contacts c cross join lateral unnest(c.insurers) as i
  where c.agent_id = p_agent
  order by 1
$$;
revoke execute on function public.agent_insurers(uuid) from public, anon;
grant execute on function public.agent_insurers(uuid) to authenticated, service_role;
