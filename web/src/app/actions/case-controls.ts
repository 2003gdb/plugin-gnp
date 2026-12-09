'use server';

import { setAssistantEnabledSchema } from '@insurance-agent-platform/contracts';
import type { ActionAccepted, AgentSettingsRow } from '@insurance-agent-platform/contracts';
import {
  caseControlSchema,
  inspectControl,
  readAssistantSettings,
  submitAssistantControl,
  submitCaseControl,
} from '@/lib/engine-portal/controls';
import type { PortalResult } from '@/lib/engine-portal/result';
import { enginePortalSession } from '@/lib/engine-portal/server';
import { viewAsPortalSession } from '@/lib/admin/view-as-portal';

export async function sendCaseControl(input: unknown): Promise<PortalResult<ActionAccepted>> {
  const session = await enginePortalSession();
  if (!session.ok) return { ...session, definitive: true };
  return submitCaseControl(session.value.client, session.value, input);
}
export async function changeEngineAssistant(input: unknown): Promise<PortalResult<ActionAccepted>> {
  const session = await enginePortalSession();
  if (!session.ok) return { ...session, definitive: true };
  return submitAssistantControl(session.value.client, session.value, input);
}
export async function refreshEngineAssistant(): Promise<PortalResult<AgentSettingsRow>> {
  const session = await enginePortalSession();
  if (!session.ok) return session;
  return readAssistantSettings(session.value.client, session.value.tenantId);
}
/** An admin's "ver como" of agentId's assistant setting, read only. */
export async function refreshViewedEngineAssistant(
  agentId: string,
): Promise<PortalResult<AgentSettingsRow>> {
  const session = await viewAsPortalSession(agentId);
  if (!session.ok) return session;
  return readAssistantSettings(session.value.client, session.value.tenantId);
}
export async function checkEngineControl(input: unknown): Promise<PortalResult<ActionAccepted>> {
  const parsed = caseControlSchema.or(setAssistantEnabledSchema).safeParse(input);
  if (!parsed.success) return { ok: false, error: 'invalid_data', definitive: true };
  const session = await enginePortalSession();
  if (!session.ok) return session;
  return inspectControl(session.value.client, {
    tenantId: session.value.tenantId,
    action: parsed.data,
  });
}
