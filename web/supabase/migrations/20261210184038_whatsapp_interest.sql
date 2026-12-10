-- Owner (2026-12-10): an agent without WhatsApp connected can mark interest in the bot from the
-- client's WhatsApp tab; we contact them when it is ready. Null until they click «Me interesa».
alter table public.agents add column whatsapp_interest_at timestamptz;

-- The agent sets it on their own row (RLS "own agent row"); a column grant, like the other profile writes.
grant update (whatsapp_interest_at) on public.agents to authenticated;
