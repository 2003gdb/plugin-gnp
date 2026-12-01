import {
  agentSettingsRowSchema,
  conversationStatusRowSchema,
  mayRoleSend,
  pauseAssistantSchema,
  portalActionRowSchema,
  releaseConversationSchema,
  sendAgentMessageSchema,
  setAssistantEnabledSchema,
  uuidSchema,
} from '@insurance-agent-platform/contracts';
import type {
  ActionAccepted,
  AgentSettingsRow,
  AppRole,
  ConversationStatusRow,
} from '@insurance-agent-platform/contracts';
import { z } from 'zod';
import type { PortalClient } from './client';
import type { PortalIssue, PortalResult } from './result';

export const caseControlSchema = z.union([
  sendAgentMessageSchema,
  pauseAssistantSchema,
  releaseConversationSchema,
]);
export type CaseControl = z.infer<typeof caseControlSchema>;
export type AssistantControl = z.infer<typeof setAssistantEnabledSchema>;
export type EngineControl = CaseControl | AssistantControl;
export interface ControlActor {
  readonly tenantId: string;
  readonly role: AppRole;
}
const invalid = (): PortalResult<never> => ({ ok: false, error: 'invalid_data' });

/** One exact case; the catalog, old contact, and message history are not authorization fallbacks. */
async function readCaseStatus(
  client: PortalClient,
  key: { readonly tenantId: string; readonly conversationId: string },
): Promise<PortalResult<ConversationStatusRow>> {
  const read = await client.read({
    view: 'conversation_status',
    schema: conversationStatusRowSchema,
    conversationId: key.conversationId,
  });
  if (!read.ok) return read;
  if (read.value.length === 0) return { ok: false, error: 'not_found', definitive: true };
  const [row] = read.value;
  return read.value.length === 1 &&
    row?.tenant_id === key.tenantId &&
    row.conversation_id === key.conversationId
    ? { ok: true, value: row }
    : invalid();
}

function controlIssue(status: ConversationStatusRow, action: CaseControl): PortalIssue | undefined {
  // Manual human communication and taking control remain possible. Only automatic return is blocked.
  return action.kind === 'release_conversation' && status.consent_refused
    ? 'consent_refused'
    : undefined;
}

export async function submitCaseControl(
  client: PortalClient,
  actor: ControlActor,
  raw: unknown,
): Promise<PortalResult<ActionAccepted>> {
  const parsed = caseControlSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: 'invalid_data', definitive: true };
  const action = parsed.data;
  if (!mayRoleSend(actor.role, action.kind))
    return { ok: false, error: 'forbidden', definitive: true };
  const status = await readCaseStatus(client, {
    tenantId: actor.tenantId,
    conversationId: action.conversation_id,
  });
  if (!status.ok) return status;
  const receipt = await inspectControl(client, { tenantId: actor.tenantId, action });
  if (receipt.ok) return client.capture(action); // the backend compares the exact idempotent body
  if (receipt.error !== 'not_found') return receipt;
  const issue = controlIssue(status.value, action);
  return issue === undefined
    ? client.capture(action)
    : { ok: false, error: issue, definitive: true };
}

export async function readAssistantSettings(
  client: PortalClient,
  tenantId: string,
): Promise<PortalResult<AgentSettingsRow>> {
  const read = await client.read({ view: 'agent_settings', schema: agentSettingsRowSchema });
  if (!read.ok) return read;
  const [row] = read.value;
  return read.value.length === 1 && row?.tenant_id === tenantId
    ? { ok: true, value: row }
    : invalid();
}

export async function submitAssistantControl(
  client: PortalClient,
  actor: ControlActor,
  raw: unknown,
): Promise<PortalResult<ActionAccepted>> {
  const parsed = setAssistantEnabledSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: 'invalid_data', definitive: true };
  if (!mayRoleSend(actor.role, parsed.data.kind))
    return { ok: false, error: 'forbidden', definitive: true };
  const settings = await readAssistantSettings(client, actor.tenantId);
  return settings.ok ? client.capture(parsed.data) : settings;
}

function matchingReceipt(
  row: z.infer<typeof portalActionRowSchema>,
  input: {
    readonly tenantId: string;
    readonly action: Pick<EngineControl, 'action_id' | 'kind'> & {
      readonly conversation_id?: string;
    };
  },
): boolean {
  return (
    row.tenant_id === input.tenantId &&
    row.action_id === input.action.action_id &&
    row.conversation_id === (input.action.conversation_id ?? null) &&
    row.kind === input.action.kind
  );
}
function actionReceipt(row: z.infer<typeof portalActionRowSchema>): PortalResult<ActionAccepted> {
  if (row.status !== 'rejected')
    return { ok: true, value: { action_id: row.action_id, status: row.status } };
  return row.reason === null
    ? invalid()
    : { ok: true, value: { action_id: row.action_id, status: 'rejected', reason: row.reason } };
}

/** `done` means the worker applied the action, never that WhatsApp delivered a message. */
export async function inspectControl(
  client: PortalClient,
  input: {
    readonly tenantId: string;
    readonly action: Pick<EngineControl, 'action_id' | 'kind'> & {
      readonly conversation_id?: string;
    };
  },
): Promise<PortalResult<ActionAccepted>> {
  const { action } = input;
  if (!uuidSchema.safeParse(action.action_id).success) return invalid();
  const read = await client.read({
    view: 'portal_actions',
    schema: portalActionRowSchema,
    actionId: action.action_id,
    ...(action.conversation_id === undefined ? {} : { conversationId: action.conversation_id }),
  });
  if (!read.ok) return read;
  if (read.value.length === 0) return { ok: false, error: 'not_found' };
  const [row] = read.value;
  return read.value.length === 1 && row !== undefined && matchingReceipt(row, input)
    ? actionReceipt(row)
    : invalid();
}
