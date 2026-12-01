// The Realtime Broadcast notice that tells the portal which view to read again (portal contract,
// section 1.3). The application layer sends it with realtime.send in the transaction of the turn. It
// carries ids and a kind, never text of the customer nor personal data: Realtime keeps its messages for
// days. Each payload is strict, so the server cannot add a field by mistake.
import { z } from 'zod';
import { uuidSchema } from './shared.ts';
import type { PortalViewName } from './views.ts';

/** The private channel of an agent: `tenant:<tenant_id>:inbox`. */
export function inboxTopic(tenantId: string): string {
  return `tenant:${tenantId}:inbox`;
}

/**
 * The `event` of every notice. One name for all of them, so the portal subscribes once and a new kind
 * does not need a new subscription; the kind goes in the payload. [propuesto]
 */
export const BROADCAST_EVENT = 'portal_change';

/** A new notice in agent_notices. */
export const noticeBroadcastSchema = z.strictObject({
  kind: z.literal('notice'),
  notice_id: uuidSchema,
  conversation_id: uuidSchema,
});

/** A new message, or a new delivery status of one, in conversation_messages. */
export const messageBroadcastSchema = z.strictObject({
  kind: z.literal('message'),
  message_id: uuidSchema,
  conversation_id: uuidSchema,
});

/** An action changed its state in portal_actions; no conversation for the actions of the agent. */
export const actionBroadcastSchema = z.strictObject({
  kind: z.literal('action'),
  action_id: uuidSchema,
  conversation_id: uuidSchema.nullable(),
});

/**
 * A turn changed the conversation: conversation_status, conversation_questions, case_file_facts,
 * readiness_by_carrier and handoffs may be new. For the turns that leave no notice nor message, such as
 * a field César captured. [propuesto: the contract did not have it]
 */
export const conversationBroadcastSchema = z.strictObject({
  kind: z.literal('conversation'),
  conversation_id: uuidSchema,
});

/** The configuration of the agent changed: read agent_settings again (section 2.4). */
export const assistantSettingBroadcastSchema = z.strictObject({
  kind: z.literal('assistant_setting'),
});

/** The payload of a Broadcast notice, discriminated by `kind`. */
export const broadcastPayloadSchema = z.discriminatedUnion('kind', [
  noticeBroadcastSchema,
  messageBroadcastSchema,
  actionBroadcastSchema,
  conversationBroadcastSchema,
  assistantSettingBroadcastSchema,
]);
export type BroadcastPayload = z.infer<typeof broadcastPayloadSchema>;
export type BroadcastKind = BroadcastPayload['kind'];

/** The views to read again for each kind of notice. */
export const viewsToReload = {
  notice: ['agent_notices'],
  message: ['conversation_messages'],
  action: ['portal_actions'],
  conversation: [
    'conversation_status',
    'conversation_questions',
    'case_file_facts',
    'readiness_by_carrier',
    'handoffs',
    // The turn that accepts a proposal also moves the stage (ADR 0017).
    'conversation_proposals',
  ],
  assistant_setting: ['agent_settings'],
} as const satisfies Record<BroadcastKind, readonly PortalViewName[]>;
