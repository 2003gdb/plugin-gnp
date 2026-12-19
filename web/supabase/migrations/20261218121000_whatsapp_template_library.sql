alter table public.agents
  add column whatsapp_message_templates jsonb not null default '[]'::jsonb
    check (jsonb_typeof(whatsapp_message_templates) = 'array'),
  add column whatsapp_templates_revision integer not null default 0;

update public.agents
set whatsapp_message_templates = jsonb_build_array(jsonb_build_object(
  'id', gen_random_uuid(),
  'name', 'Seguimiento general',
  'message', whatsapp_message_template,
  'reason', 'general'
))
where whatsapp_message_template is not null;

grant update (whatsapp_message_templates, whatsapp_templates_revision)
  on public.agents to authenticated;
