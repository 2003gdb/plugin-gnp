-- An agent signed in to the portal may only write their own messages as the agent.
-- Customer and bot messages come from the pipeline, which uses the service key and bypasses RLS.
-- Before this, "own messages" let an agent insert or rewrite a message as "customer" in their tenant.
drop policy "own messages" on public.messages;

create policy "own messages, read" on public.messages
  for select to authenticated using (agent_id = (select auth.uid()));

create policy "own agent messages, insert" on public.messages
  for insert to authenticated
  with check (agent_id = (select auth.uid()) and sender = 'agent');

-- The portal marks its own sends as failed or stores the provider id; never other senders' messages.
create policy "own agent messages, update" on public.messages
  for update to authenticated
  using (agent_id = (select auth.uid()) and sender = 'agent')
  with check (agent_id = (select auth.uid()) and sender = 'agent');

-- Deleting stays as before: the test chat reset deletes its contact, and the messages go with it.
create policy "own messages, delete" on public.messages
  for delete to authenticated using (agent_id = (select auth.uid()));
