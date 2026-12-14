import 'server-only';

// Which bot-engine conversations belong to one client, for the WhatsApp tab of the panel.
import { listCases } from '@/lib/engine-portal/case-file';
import { readLegacyLinks } from '@/lib/engine-portal/legacy-links';
import { ISSUE_TEXT } from '@/lib/engine-portal/result';
import type { PortalSession } from '@/lib/engine-portal/server';
import { phoneKey } from './attention-reasons';
import type { ContactLinks } from './client-types';

/**
 * The engine cases of this client, read with the given engine session: the ones linked by hand and the
 * visual candidates with the exact full international phone. An explicit link always wins; no
 * canonical association or identity is created by this read.
 */
export async function contactLinks(
  contact: { id: string; wa_id: string | null },
  session: PortalSession,
): Promise<ContactLinks> {
  const [linked, cases] = await Promise.all([
    readLegacyLinks(session.client, session.tenantId),
    listCases(session.client, session.tenantId),
  ]);
  const key = phoneKey(contact.wa_id);
  const linkedCases = new Set(linked.ok ? linked.value.map((row) => row.conversation_id) : []);
  const byPhone =
    linked.ok && cases.ok && key !== null
      ? cases.value
          .filter(
            (row) =>
              !linkedCases.has(row.conversation_id) && phoneKey(row.customer_whatsapp) === key,
          )
          .map((row) => row.conversation_id)
      : [];
  const byHand = linked.ok
    ? linked.value
        .filter((row) => row.legacy_contact_id === contact.id)
        .map((row) => row.conversation_id)
    : [];
  const issue = !linked.ok ? linked.error : !cases.ok ? cases.error : undefined;
  return {
    ids: [...new Set([...byHand, ...byPhone])],
    message: issue === undefined ? null : ISSUE_TEXT[issue],
    mfa: issue === 'mfa',
  };
}
