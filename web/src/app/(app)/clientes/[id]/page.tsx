import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { JSX } from 'react';
import { ContactDataForm } from '@/components/crm/contact-data-form';
import { BotPauseToggle, StageSelect } from '@/components/crm/contact-controls';
import { toContactData } from '@/components/crm/contact-data';
import { formatPhone } from '@/components/crm/format';
import { MessageThread } from '@/components/crm/message-thread';
import { PolicyForm } from '@/components/crm/policy-form';
import { ReplyBox } from '@/components/crm/reply-box';
import { Card } from '@/components/ui';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MESSAGE_LIMIT = 200;

export default async function ClientePage({
  params,
}: PageProps<'/clientes/[id]'>): Promise<JSX.Element> {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const [contactRes, messagesRes] = await Promise.all([
    supabase
      .from('contacts')
      .select(
        'id, name, wa_id, stage, data, bot_paused, client_type, lines, next_contact_on, policy_number, policy_start_on, coverage',
      )
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('messages')
      .select('id, sender, body, created_at, status, error')
      .eq('contact_id', id)
      .order('created_at', { ascending: false })
      .limit(MESSAGE_LIMIT),
  ]);
  if (contactRes.error !== null || messagesRes.error !== null) {
    logger.error('cliente_detail_failed', { error: contactRes.error ?? messagesRes.error });
    throw new Error('No se pudo cargar este cliente.');
  }
  const contact = contactRes.data;
  if (contact === null) notFound(); // RLS hides other agents' contacts, so they land here too.

  const messages = [...messagesRes.data].reverse(); // oldest first
  const data = toContactData(contact.data);
  const phone = formatPhone(contact.wa_id);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link
        href="/clientes"
        className="inline-block py-2 text-sm text-neutral-600 hover:text-neutral-900"
      >
        &larr; Clientes
      </Link>

      <header className="space-y-1">
        <h1 className="text-2xl font-semibold break-words">
          {contact.name !== '' ? contact.name : phone}
        </h1>
        {contact.name !== '' ? <p className="text-neutral-600">{phone}</p> : null}
      </header>

      <Card className="space-y-5">
        <StageSelect contactId={contact.id} stage={contact.stage} />
        <BotPauseToggle contactId={contact.id} paused={contact.bot_paused} />
      </Card>

      <Card className="space-y-3">
        <h2 className="text-sm font-medium text-neutral-500">Cliente y póliza</h2>
        <PolicyForm contactId={contact.id} values={contact} />
      </Card>

      <Card className="space-y-3">
        <h2 className="text-sm font-medium text-neutral-500">Conversación</h2>
        <MessageThread messages={messages} />
        <ReplyBox contactId={contact.id} />
      </Card>

      <Card className="space-y-3">
        <h2 className="text-sm font-medium text-neutral-500">Datos</h2>
        <ContactDataForm contactId={contact.id} name={contact.name} data={data} />
      </Card>
    </div>
  );
}
