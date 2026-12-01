'use server';

import { mayRoleSend, uuidSchema } from '@insurance-agent-platform/contracts';
import type { ActionAccepted } from '@insurance-agent-platform/contracts';
import { loadCaseFile } from '@/lib/engine-portal/case-file';
import type { CaseFile, CaseWorkspaceData } from '@/lib/engine-portal/case-file';
import { correctCaseField, inspectCaseAction } from '@/lib/engine-portal/correction';
import type { PortalResult } from '@/lib/engine-portal/result';
import { enginePortalSession } from '@/lib/engine-portal/server';

export async function refreshCaseFile(conversationId: string): Promise<PortalResult<CaseFile>> {
  const session = await enginePortalSession();
  if (!session.ok) return session;
  return loadCaseFile(session.value.client, { tenantId: session.value.tenantId, conversationId });
}

export async function loadCaseWorkspace(
  conversationId: string,
): Promise<PortalResult<CaseWorkspaceData>> {
  const session = await enginePortalSession();
  if (!session.ok) return session;
  const { client, tenantId, role, actionsConfigured } = session.value;
  const file = await loadCaseFile(client, { tenantId, conversationId });
  if (!file.ok) return file;
  return {
    ok: true,
    value: {
      file: file.value,
      canEdit: actionsConfigured && mayRoleSend(role, 'capture_field'),
      canControl: actionsConfigured && mayRoleSend(role, 'pause_assistant'),
    },
  };
}

export async function submitCaseCorrection(input: unknown): Promise<PortalResult<ActionAccepted>> {
  const session = await enginePortalSession();
  if (!session.ok) return session;
  if (!mayRoleSend(session.value.role, 'capture_field')) return { ok: false, error: 'forbidden' };
  return correctCaseField(session.value.client, session.value.tenantId, input);
}

export async function checkCaseCorrection(
  conversationId: string,
  actionId: string,
): Promise<PortalResult<ActionAccepted>> {
  if (!uuidSchema.safeParse(conversationId).success || !uuidSchema.safeParse(actionId).success)
    return { ok: false, error: 'invalid_data' };
  const session = await enginePortalSession();
  if (!session.ok) return session;
  return inspectCaseAction(session.value.client, {
    tenantId: session.value.tenantId,
    conversationId,
    actionId,
  });
}
