-- Onboarding asks only the agent's name and whether they are an agent or a broker (2026-11-23).
-- The CRM keeps each client's type, insurance lines and policy, apart from the stage of the process:
-- a current client can be in the middle of buying another policy.

alter table public.agents
  add column agent_type text check (agent_type in ('agente', 'corredor')); -- null = not answered yet

create type public.client_type as enum ('prospecto', 'cliente', 'antiguo_cliente');

alter table public.contacts
  add column client_type public.client_type not null default 'prospecto',
  add column next_contact_on date,
  add column lines text[] not null default '{}'
    check (lines <@ array['autos', 'vida', 'gastos_medicos', 'hogar', 'danos', 'otro']),
  add column policy_number text check (char_length(policy_number) <= 60),
  add column policy_start_on date,
  add column coverage text check (char_length(coverage) <= 500);

-- The public agent page is gone: nothing reads it, and it exposed name, email and city to anon.
-- The columns stay (slug still routes the Jotform bridge).
drop function public.agent_page(text);
