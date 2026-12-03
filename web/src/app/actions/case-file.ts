'use server';

import { mayRoleSend, uuidSchema } from '@insurance-agent-platform/contracts';
import type { ActionAccepted } from '@insurance-agent-platform/contracts';
import { loadCaseFile } from '@/lib/engine-portal/case-file';
import type { CaseFile, CaseWorkspaceData } from '@/lib/engine-portal/case-file';
import { correctCaseField, inspectCaseAction } from '@/lib/engine-portal/correction';
import type { PortalResult } from '@/lib/engine-portal/result';
import { enginePortalSession, type PortalSession } from '@/lib/engine-portal/server';
import { viewAsPortalSession } from '@/lib/admin/view-as-portal';

type Session = PortalResult<PortalSession>;

async function refreshWith(
  session: Session,
  conversationId: string,
): Promise<PortalResult<CaseFile>> {
  if (!session.ok) return session;
  return loadCaseFile(session.value.client, { tenantId: session.value.tenantId, conversationId });
}

async function workspaceWith(
  session: Session,
  conversationId: string,
): Promise<PortalResult<CaseWorkspaceData>> {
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

export async function refreshCaseFile(conversationId: string): Promise<PortalResult<CaseFile>> {
  return refreshWith(await enginePortalSession(), conversationId);
}

export async function loadCaseWorkspace(
  conversationId: string,
): Promise<PortalResult<CaseWorkspaceData>> {
  return workspaceWith(await enginePortalSession(), conversationId);
}

/** An admin's "ver como" of agentId's case, read only (lib/admin/view-as-portal.ts). */
export async function refreshViewedCaseFile(
  agentId: string,
  conversationId: string,
): Promise<PortalResult<CaseFile>> {
  return refreshWith(await viewAsPortalSession(agentId), conversationId);
}

export async function loadViewedCaseWorkspace(
  agentId: string,
  conversationId: string,
): Promise<PortalResult<CaseWorkspaceData>> {
  return workspaceWith(await viewAsPortalSession(agentId), conversationId);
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
