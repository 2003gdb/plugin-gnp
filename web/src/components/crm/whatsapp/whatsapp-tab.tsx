'use client';

// The client's WhatsApp tab: one message history, or the state that explains why there is none.
import type { JSX } from 'react';
import { ErrorText } from '@/components/ui';
import type { ContactLinks } from '@/lib/crm/clients-data';
import { NoMessages, VerifyAccess, WhatsAppHistoryView } from './whatsapp-history';
import { WhatsAppInterest } from './whatsapp-interest';

export function WhatsAppTab({
  hasBotEngine,
  links,
  viewAs,
}: {
  hasBotEngine: boolean;
  links: ContactLinks;
  viewAs: string | undefined;
}): JSX.Element {
  if (!hasBotEngine) return <WhatsAppInterest readOnly={viewAs !== undefined} />;
  if (links.mfa) return <VerifyAccess />;
  if (links.message !== null) return <ErrorText>No se pudieron cargar los mensajes.</ErrorText>;
  if (links.ids.length === 0) return <NoMessages />;
  return <WhatsAppHistoryView conversationIds={links.ids} viewAs={viewAs} />;
}
