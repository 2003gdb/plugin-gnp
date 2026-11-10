-- RLS filters messages by agent_id; also covers the messages_agent_id_fkey foreign key.
create index messages_agent on public.messages (agent_id);
