'use server';

import { mayRoleSend, uuidSchema } from '@insurance-agent-platform/contracts';
import type { ActionAccepted } from '@insurance-agent-platform/contracts';
import { legacyDirectory } from '@/lib/engine-portal/legacy-directory';
import {
  inspectLegacyLink,
  loadLegacyAssociation,
  submitLegacyLinkFromSession,
} from '@/lib/engine-portal/legacy-links';
import type { LegacyAssociation } from '@/lib/engine-portal/legacy-links';
import { enginePortalSession } from '@/lib/engine-portal/server';
import type { PortalResult } from '@/lib/engine-portal/result';

export async function refreshLegacyAssociation(
  conversationId: string,
): Promise<PortalResult<LegacyAssociation>> {
  if (!uuidSchema.safeParse(conversationId).success) return { ok: false, error: 'invalid_data' };
  const session = await enginePortalSession();
  if (!session.ok) return session;
  if (!mayRoleSend(session.value.role, 'link_legacy_contact'))
    return { ok: false, error: 'forbidden' };
  return loadLegacyAssociation(session.value.client, legacyDirectory(session.value.tenantId), {
    tenantId: session.value.tenantId,
    conversationId,
  });
}

export async function sendLegacyLink(input: unknown): Promise<PortalResult<ActionAccepted>> {
  return submitLegacyLinkFromSession(
    { session: await enginePortalSession(), directory: legacyDirectory },
    input,
  );
}

export async function checkLegacyLink(input: unknown): Promise<PortalResult<ActionAccepted>> {
  const session = await enginePortalSession();
  if (!session.ok) return session;
  if (!mayRoleSend(session.value.role, 'link_legacy_contact'))
    return { ok: false, error: 'forbidden' };
  return inspectLegacyLink(session.value.client, session.value.tenantId, input);
}
