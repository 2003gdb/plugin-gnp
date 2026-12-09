-- One explicitly verified case of origin per commercial policy. Keep the original review as
-- provenance when a policy or confirmation changes. The engine remains the owner of case identity.
create table public.policy_case_links (
  agent_id uuid not null,
  policy_id uuid not null,
  conversation_id uuid not null,
  legacy_contact_id uuid not null,
  confirmation_id uuid not null references public.policy_term_confirmations(id),
  linked_by uuid not null,
  linked_at timestamptz not null default clock_timestamp(),
  primary key (agent_id, policy_id)
);

create index policy_case_links_conversation_idx
  on public.policy_case_links (agent_id, conversation_id);

alter table public.policy_case_links enable row level security;
revoke all on public.policy_case_links from public, anon, authenticated, service_role;

create function public.confirm_policy_term_for_case(
  p_agent uuid,
  p_actor uuid,
  p_policy uuid,
  p_expected_updated_at timestamptz,
  p_evidence_ref text,
  p_conversation uuid
) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  linked_contact uuid;
  origin public.policy_case_links%rowtype;
  reviewed_confirmation uuid;
begin
  -- The CRM can install independently. Only explicitly case-scoped reviews require the engine.
  if p_conversation is null or to_regclass('engine.legacy_contact_case_links') is null then
    raise exception using errcode = 'P2101', message = 'policy_case_link_unavailable';
  end if;

  -- Serialize the origin decision with competing confirmations, policy edits and holder inserts
  -- (policy_people references this policy via its composite FK).
  perform 1 from public.policies p
    where p.agent_id = p_agent and p.id = p_policy for update;
  if not found then return null; end if;

  select l.legacy_contact_id into linked_contact
    from engine.legacy_contact_case_links l
    where l.tenant_id = p_agent and l.conversation_id = p_conversation;
  if not found then
    raise exception using errcode = 'P2101', message = 'policy_case_link_unavailable';
  end if;

  perform 1 from public.contacts c
    where c.agent_id = p_agent and c.id = linked_contact for key share;
  if not found then
    raise exception using errcode = 'P2101', message = 'policy_case_link_unavailable';
  end if;

  -- Lock existing associations as well: changing another role to contratante must also wait.
  perform 1 from public.policy_people pp
    where pp.agent_id = p_agent and pp.policy_id = p_policy
    order by pp.contact_id, pp.role for update;
  if not exists (
    select 1 from public.policy_people pp
    where pp.agent_id = p_agent and pp.policy_id = p_policy and pp.role = 'contratante'
    and pp.contact_id = linked_contact
  ) or exists (
    select 1 from public.policy_people pp
    where pp.agent_id = p_agent and pp.policy_id = p_policy and pp.role = 'contratante'
    and pp.contact_id <> linked_contact
  ) then
    raise exception using errcode = 'P2101', message = 'policy_case_link_unavailable';
  end if;

  select l.* into origin from public.policy_case_links l
    where l.agent_id = p_agent and l.policy_id = p_policy;
  if found and (origin.conversation_id <> p_conversation or origin.legacy_contact_id <> linked_contact) then
    raise exception using errcode = 'P2102', message = 'policy_case_origin_conflict';
  end if;

  reviewed_confirmation := public.confirm_policy_term(
    p_agent, p_actor, p_policy, p_expected_updated_at, p_evidence_ref
  );
  if reviewed_confirmation is null then return null; end if;

  if origin.policy_id is null then
    insert into public.policy_case_links (
      agent_id, policy_id, conversation_id, legacy_contact_id, confirmation_id, linked_by
    ) values (
      p_agent, p_policy, p_conversation, linked_contact, reviewed_confirmation, p_actor
    );
  end if;
  return reviewed_confirmation;
end
$$;

alter function public.confirm_policy_term_for_case(uuid, uuid, uuid, timestamptz, text, uuid)
  owner to postgres;
revoke execute on function public.confirm_policy_term_for_case(uuid, uuid, uuid, timestamptz, text, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.confirm_policy_term_for_case(uuid, uuid, uuid, timestamptz, text, uuid)
  to service_role;
