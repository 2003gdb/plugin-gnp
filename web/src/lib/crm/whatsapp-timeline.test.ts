import {
  conversationMessageRowSchema,
  conversationStatusRowSchema,
} from '@insurance-agent-platform/contracts';
import type { ConversationMessageRow } from '@insurance-agent-platform/contracts';
import { describe, expect, it } from 'vitest';
import { fixtureRows, TENANT } from '@/lib/engine-portal/test-support/fixture';
import { buildTimeline, currentConversation, type ClientConversation } from './whatsapp-timeline';

const STATUS = conversationStatusRowSchema.parse(fixtureRows().conversation_status?.[0]);
const C1 = '0193b2c4-0000-7000-8000-00000000c001';
const C2 = '0193b2c4-0000-7000-8000-00000000c002';
let next = 0;

function message(conversation: string, at: string, text: string): ConversationMessageRow {
  next += 1;
  return conversationMessageRowSchema.parse({
    tenant_id: TENANT,
    conversation_id: conversation,
    message_id: `0193b2c4-0000-7000-8000-${String(next).padStart(12, '0')}`,
    direction: 'inbound',
    author: 'customer',
    body_text: text,
    redactions: [],
    group_id: null,
    question_ids: [],
    template_name: null,
    delivery_status: null,
    error_code: null,
    error_title: null,
    created_at: at,
    status_at: null,
    sent_by_user_id: null,
  });
}

function conversation(id: string, updated: string, messages: ConversationMessageRow[]) {
  return {
    status: { ...STATUS, conversation_id: id, updated_at: updated },
    messages,
  } satisfies ClientConversation;
}

describe('buildTimeline', () => {
  it('joins conversations oldest first, in time order, with a divider before each later one', () => {
    const later = conversation(C2, '2026-12-03T10:00:00Z', [
      message(C2, '2026-12-03T09:05:00Z', 'segundo'),
      message(C2, '2026-12-03T09:00:00Z', 'hola otra vez'),
    ]);
    const first = conversation(C1, '2026-09-03T10:00:00Z', [
      message(C1, '2026-09-03T09:00:00Z', 'quiero cotizar'),
    ]);
    const items = buildTimeline([later, first]);
    expect(items.map((i) => (i.kind === 'divider' ? `— ${i.at}` : i.message.body_text))).toEqual([
      'quiero cotizar',
      '— 2026-12-03T09:00:00Z',
      'hola otra vez',
      'segundo',
    ]);
  });

  it('compares instants, not text, when offsets differ', () => {
    const items = buildTimeline([
      conversation(C1, '2026-12-03T10:00:00Z', [
        message(C1, '2026-12-03T10:00:00Z', 'b'),
        message(C1, '2026-12-03T03:30:00-06:00', 'a'),
      ]),
    ]);
    expect(items.map((i) => (i.kind === 'message' ? i.message.body_text : '—'))).toEqual([
      'a',
      'b',
    ]);
  });

  it('skips conversations without messages and returns nothing when there are none', () => {
    expect(buildTimeline([conversation(C1, '2026-12-03T10:00:00Z', [])])).toEqual([]);
    expect(buildTimeline([])).toEqual([]);
  });
});

describe('currentConversation', () => {
  it('picks the conversation with the newest activity', () => {
    const old = conversation(C1, '2026-09-03T10:00:00Z', [
      message(C1, '2026-09-03T09:00:00Z', 'x'),
    ]);
    const recent = conversation(C2, '2026-12-01T10:00:00Z', [
      message(C2, '2026-12-03T09:00:00Z', 'y'),
    ]);
    expect(currentConversation([old, recent])?.status.conversation_id).toBe(C2);
    expect(currentConversation([])).toBeNull();
  });
});
