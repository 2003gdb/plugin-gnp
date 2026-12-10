-- Ensure deleting an account from auth.users cascades cleanly across every agent-owned table
-- without leaving orphans or failing on foreign key constraints.

-- Policy term confirmations and policy case links may not exist yet on all branches (e.g. develop);
-- attach ON DELETE CASCADE when present, cleaning up any pre-existing orphans first.
do $$
begin
  -- Some environments already removed quotes before this migration was deployed.
  if to_regclass('public.quotes') is not null then
    alter table public.quotes
      drop constraint if exists quotes_agent_id_policy_id_fkey,
      add constraint quotes_agent_id_policy_id_fkey
        foreign key (agent_id, policy_id) references public.policies (agent_id, id) on delete cascade;
  end if;

  if to_regclass('public.policy_case_links') is not null then
    delete from public.policy_case_links l
    where not exists (select 1 from public.agents a where a.id = l.agent_id);
  end if;

  if to_regclass('public.policy_term_confirmations') is not null then
    delete from public.policy_term_confirmations c
    where not exists (select 1 from public.agents a where a.id = c.agent_id);

    alter table public.policy_term_confirmations
      drop constraint if exists policy_term_confirmations_agent_id_fkey,
      add constraint policy_term_confirmations_agent_id_fkey
        foreign key (agent_id) references public.agents (id) on delete cascade;
  end if;

  if to_regclass('public.policy_case_links') is not null then
    alter table public.policy_case_links
      drop constraint if exists policy_case_links_agent_id_fkey,
      add constraint policy_case_links_agent_id_fkey
        foreign key (agent_id) references public.agents (id) on delete cascade,
      drop constraint if exists policy_case_links_confirmation_id_fkey,
      add constraint policy_case_links_confirmation_id_fkey
        foreign key (confirmation_id) references public.policy_term_confirmations (id) on delete cascade;
  end if;
end $$;
