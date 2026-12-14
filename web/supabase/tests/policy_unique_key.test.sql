-- Run after 20261213130000_policy_unique_key: one policy per (agent, insurer key, policy number key).
begin;
do $$
declare a uuid := (select id from public.agents order by created_at limit 1);
begin
  insert into public.policies (agent_id, insurer, policy_number) values (a, 'Quálitas', '0100009999');
  begin
    insert into public.policies (agent_id, insurer, policy_number) values (a, 'qualitas ', '100009999');
    raise exception 'duplicate policy accepted';
  exception when unique_violation then null;
  end;
  insert into public.policies (agent_id, insurer, policy_number) values (a, 'GNP', '0100009999');
  insert into public.policies (agent_id, insurer, policy_number) values (a, 'GNP', null), (a, 'GNP', null);
  raise notice 'PASS unique policy key';
end $$;
rollback;
