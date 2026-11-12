-- Message pipeline safety and connection health.

-- Messages that never reached WhatsApp stay visible in the CRM with the reason.
alter table public.messages
  add column status text not null default 'sent' check (status in ('sent', 'failed')),
  add column error text;

-- Bumped on every bot step. Two messages from the same customer handled at once cannot both move the bot.
alter table public.contacts
  add column bot_version integer not null default 0;

-- Why the number dropped (Kapso disconnect events or the health check) and when.
alter table public.whatsapp_connections
  add column status_reason text,
  add column disconnected_at timestamptz;
