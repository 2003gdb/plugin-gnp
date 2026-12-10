import { describe, expect, it } from 'vitest';
import { conversationStatusRowSchema } from '@insurance-agent-platform/contracts';
import { fakePortal, fixtureRows, TENANT } from './test-support/fixture';
import { loadConversationHistory } from './conversation-history';

const STATUS = conversationStatusRowSchema.parse(fixtureRows().conversation_status?.[0]);
const C1 = '0193b2c4-0000-7000-8000-00000000c001';
const C2 = '0193b2c4-0000-7000-8000-00000000c002';

function message(conversation: string, id: string, tenant = TENANT): object {
  return {
    tenant_id: tenant,
    conversation_id: conversation,
    message_id: id,
    direction: 'inbound',
    author: 'customer',
    body_text: 'hola',
    redactions: [],
    group_id: null,
    question_ids: [],
    template_name: null,
    delivery_status: null,
    error_code: null,
    error_title: null,
    created_at: '2026-12-03T09:00:00Z',
    status_at: null,
    sent_by_user_id: null,
  };
}

/** Answers each view filtered by its conversation_id, like the Data API does. */
function portal(messages: Record<string, object[]>) {
  return fakePortal({
    response: (url) => {
      const view = url.pathname.split('/').at(-1);
      const id = url.searchParams.get('conversation_id')?.replace('eq.', '') ?? '';
      if (url.searchParams.get('offset') !== '0') return Response.json([]);
      if (view === 'conversation_status')
        return Response.json([{ ...STATUS, conversation_id: id }]);
      if (view === 'conversation_messages') return Response.json(messages[id] ?? []);
      return undefined;
    },
  });
}

describe('loadConversationHistory', () => {
  it('reads state and messages of each conversation, ignoring repeated or invalid ids', async () => {
    const { client, calls } = portal({
      [C1]: [message(C1, '0193b2c4-0000-7000-8000-000000000001')],
      [C2]: [message(C2, '0193b2c4-0000-7000-8000-000000000002')],
    });
    const result = await loadConversationHistory(client, TENANT, [C1, C2, C1, 'nope']);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.map((c) => c.status.conversation_id)).toEqual([C1, C2]);
    expect(result.value.map((c) => c.messages.length)).toEqual([1, 1]);
    expect(calls.every(({ init }) => (init?.method ?? 'GET') === 'GET')).toBe(true);
  });

  it('refuses rows of another tenant', async () => {
    const other = '0193b2c4-0000-7000-8000-0000000000ff';
    const { client } = portal({
      [C1]: [message(C1, '0193b2c4-0000-7000-8000-000000000003', other)],
    });
    expect(await loadConversationHistory(client, TENANT, [C1])).toEqual({
      ok: false,
      error: 'invalid_data',
    });
  });

  it('returns an empty history without reading when there are no conversations', async () => {
    const { client, calls } = portal({});
    expect(await loadConversationHistory(client, TENANT, [])).toEqual({ ok: true, value: [] });
    expect(calls).toEqual([]);
  });
});
