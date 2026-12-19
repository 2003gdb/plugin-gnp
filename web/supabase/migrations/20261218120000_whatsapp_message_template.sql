alter table public.agents
  add column whatsapp_message_template text
  check (char_length(whatsapp_message_template) between 1 and 1000);

grant update (whatsapp_message_template) on public.agents to authenticated;
