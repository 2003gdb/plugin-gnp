-- Read-only. Groups of policies that share (agent, insurer key, policy number key).
-- Counts only, no names. Run before adding the unique index on policies.
select
  p.agent_id,
  public.insurer_key(p.insurer) as insurer_key,
  public.policy_number_key(p.policy_number) as policy_key,
  count(*) as policies
from public.policies p
where p.policy_number is not null
group by 1, 2, 3
having count(*) > 1
order by policies desc, p.agent_id, insurer_key, policy_key;
