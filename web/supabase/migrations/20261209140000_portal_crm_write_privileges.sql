-- Keep the same ownership RLS in both portal histories. Data API roles also need a grant
-- for each write; table-level grants would let them bypass the portfolio server actions.
revoke insert, update, delete, truncate, references, trigger
  on public.agents, public.contacts, public.policies, public.vehicles, public.policy_people,
    public.policy_receipts, public.policy_commission_deposits, public.quotes, public.field_changes,
    public.import_batches, public.not_family
  from public, anon, authenticated;

-- Profile and onboarding writes in both portals, plus compare-and-swap on directory metadata.
grant update (name, agent_type, slug, onboarding_step) on public.agents to authenticated;
grant update (name, lines) on public.contacts to authenticated;

-- The older portal still adds missing prospects in its attention view with ON CONFLICT DO NOTHING.
grant insert (agent_id, wa_id, name, client_type) on public.contacts to authenticated;
