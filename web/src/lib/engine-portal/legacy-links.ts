import {
  conversationStatusRowSchema,
  legacyContactCaseRowSchema,
  linkLegacyContactSchema,
  mayRoleSend,
  portalActionRowSchema,
} from '@insurance-agent-platform/contracts';
import type {
  ActionAccepted,
  AppRole,
  LegacyContactCaseRow,
} from '@insurance-agent-platform/contracts';
import { z } from 'zod';
import type { PortalClient } from './client';
import type { PortalResult } from './result';

/** Existing portal rows are read with the user's JWT/RLS, never with a service credential. */
export const legacyContactSchema = z.object({
  id: z.uuid(),
  agent_id: z.uuid(),
  name: z.string(),
  wa_id: z.string().nullable(),
});
export type LegacyContact = z.infer<typeof legacyContactSchema>;
export type LegacyLinkAction = z.infer<typeof linkLegacyContactSchema>;
export interface LegacyDirectory {
  list(): Promise<PortalResult<readonly LegacyContact[]>>;
}
export interface LegacyAssociation {
  readonly conversationId: string;
  readonly link: LegacyContactCaseRow | null;
  readonly contact: LegacyContact | null;
  readonly candidates: readonly LegacyContact[];
}
interface Actor {
  readonly tenantId: string;
  readonly role: AppRole;
}

export interface LegacyLinkContext {
  readonly client: PortalClient;
  readonly directory: LegacyDirectory;
  readonly actor: Actor;
}

/** Session is a verified server result; an unsuccessful session cannot have reached the backend. */
export async function submitLegacyLinkFromSession(
  context: {
    readonly session: PortalResult<Actor & { readonly client: PortalClient }>;
    readonly directory: (tenantId: string) => LegacyDirectory;
  },
  raw: unknown,
): Promise<PortalResult<ActionAccepted>> {
  if (!context.session.ok) return { ...context.session, definitive: true };
  const { value } = context.session;
  return submitLegacyLink(
    { client: value.client, directory: context.directory(value.tenantId), actor: value },
    raw,
  );
}

export async function readLegacyLinks(
  client: PortalClient,
  tenantId: string,
  conversationId?: string,
): Promise<PortalResult<readonly LegacyContactCaseRow[]>> {
  const result = await client.read({
    view: 'legacy_contact_cases',
    schema: legacyContactCaseRowSchema,
    ...(conversationId === undefined ? {} : { conversationId }),
  });
  if (!result.ok) return result;
  const ids = result.value.map((row) => row.conversation_id);
  return result.value.every(
    (row) =>
      row.tenant_id === tenantId &&
      (conversationId === undefined || row.conversation_id === conversationId),
  ) && new Set(ids).size === ids.length
    ? result
    : { ok: false, error: 'invalid_data' };
}

/** A stale/deleted/transferred public contact never becomes an unlinked case or another contact. */
export async function loadLegacyAssociation(
  client: PortalClient,
  directory: LegacyDirectory,
  key: { readonly tenantId: string; readonly conversationId: string },
): Promise<PortalResult<LegacyAssociation>> {
  const [links, contacts] = await Promise.all([
    readLegacyLinks(client, key.tenantId, key.conversationId),
    directory.list(),
  ]);
  if (!links.ok) return links;
  if (!contacts.ok) return contacts;
  if (
    contacts.value.some((row) => row.agent_id !== key.tenantId) ||
    new Set(contacts.value.map((row) => row.id)).size !== contacts.value.length
  )
    return { ok: false, error: 'invalid_data' };
  const link = links.value[0] ?? null;
  const contact =
    link === null ? null : contacts.value.find((row) => row.id === link.legacy_contact_id);
  if (contact === undefined) return { ok: false, error: 'legacy_contact_not_found' };
  return {
    ok: true,
    value: { conversationId: key.conversationId, link, contact, candidates: contacts.value },
  };
}

function receiptMatches(
  row: z.infer<typeof portalActionRowSchema>,
  tenantId: string,
  action: LegacyLinkAction,
): boolean {
  return (
    row.tenant_id === tenantId &&
    row.conversation_id === action.conversation_id &&
    row.action_id === action.action_id &&
    row.kind === action.kind
  );
}
function receiptOutcome(row: z.infer<typeof portalActionRowSchema>): PortalResult<ActionAccepted> {
  if (row.status !== 'rejected')
    return { ok: true, value: { action_id: row.action_id, status: row.status } };
  return row.reason === null
    ? { ok: false, error: 'invalid_data' }
    : { ok: true, value: { action_id: row.action_id, status: 'rejected', reason: row.reason } };
}

export async function inspectLegacyLink(
  client: PortalClient,
  tenantId: string,
  raw: unknown,
): Promise<PortalResult<ActionAccepted>> {
  const parsed = linkLegacyContactSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: 'invalid_data', definitive: true };
  const action = parsed.data;
  const result = await client.read({
    view: 'portal_actions',
    schema: portalActionRowSchema,
    conversationId: action.conversation_id,
    actionId: action.action_id,
  });
  if (!result.ok) return result;
  if (result.value.length === 0) return { ok: false, error: 'not_found' };
  const [row] = result.value;
  return result.value.length === 1 && row !== undefined && receiptMatches(row, tenantId, action)
    ? receiptOutcome(row)
    : { ok: false, error: 'invalid_data' };
}

async function ownedConversation(
  client: PortalClient,
  key: { readonly tenantId: string; readonly conversationId: string },
): Promise<PortalResult<true>> {
  const status = await client.read({
    view: 'conversation_status',
    schema: conversationStatusRowSchema,
    conversationId: key.conversationId,
  });
  if (!status.ok) return status;
  const [row] = status.value;
  return status.value.length === 1 &&
    row?.tenant_id === key.tenantId &&
    row.conversation_id === key.conversationId
    ? { ok: true, value: true }
    : { ok: false, error: 'not_found', definitive: true };
}
function associationIssue(
  association: LegacyAssociation,
  action: LegacyLinkAction,
): 'legacy_contact_not_found' | 'legacy_contact_conflict' | undefined {
  if (!association.candidates.some((row) => row.id === action.legacy_contact_id))
    return 'legacy_contact_not_found';
  return association.link !== null &&
    association.link.legacy_contact_id !== action.legacy_contact_id
    ? 'legacy_contact_conflict'
    : undefined;
}

/** Existing receipts go to the backend first so a lost response never becomes a different action. */
export async function submitLegacyLink(
  context: LegacyLinkContext,
  raw: unknown,
): Promise<PortalResult<ActionAccepted>> {
  const { client, directory, actor } = context;
  const parsed = linkLegacyContactSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: 'invalid_data', definitive: true };
  if (!mayRoleSend(actor.role, parsed.data.kind))
    return { ok: false, error: 'forbidden', definitive: true };
  const action = parsed.data;
  const prior = await inspectLegacyLink(client, actor.tenantId, action);
  if (prior.ok) return client.capture(action);
  if (prior.error !== 'not_found') return prior;
  const owned = await ownedConversation(client, {
    tenantId: actor.tenantId,
    conversationId: action.conversation_id,
  });
  if (!owned.ok) return owned;
  const association = await loadLegacyAssociation(client, directory, {
    tenantId: actor.tenantId,
    conversationId: action.conversation_id,
  });
  if (!association.ok) return association;
  const issue = associationIssue(association.value, action);
  return issue === undefined
    ? client.capture(action)
    : { ok: false, error: issue, definitive: true };
}
