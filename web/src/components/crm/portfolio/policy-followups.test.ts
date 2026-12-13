import { describe, expect, it } from 'vitest';
import type { AttentionTaskItem } from '@/lib/crm/attention-queue';
import type { QueueEntry } from '../attention-v2/helpers';
import { cancelledPolicyPriority, partitionClientFollowups } from './policy-followups';

function makeEntry(overrides: Partial<AttentionTaskItem> = {}): QueueEntry {
  const item: AttentionTaskItem = {
    itemKey: 'rechazo:000100:FOL-1',
    milestone: 'urgent',
    baseMilestone: 'urgent',
    followupStatus: 'pendiente',
    category: 'rechazo',
    contactId: 'c-main',
    policyId: 'pol-1',
    policyNumber: '000100',
    externalFolio: 'FOL-1',
    clientName: 'Ana López',
    phone: '+525511112222',
    waDigits: '525511112222',
    shortTag: 'Rechazo',
    tone: 'red',
    policySummary: 'GNP · Autos · 100',
    amountSummary: '$2,180.00',
    suggestedSnoozeDays: 2,
    contactedAt: null,
    resolvedAt: null,
    snoozeUntil: null,
    daysUntil: -1,
    ...overrides,
  };
  return {
    item,
    origin: item.baseMilestone,
    status: item.followupStatus,
  };
}

describe('partitionClientFollowups', () => {
  it('groups two rejected receipts under the same policy, matches group member policies, and keeps bot cases unlinked', () => {
    const receipt1 = makeEntry({
      itemKey: 'rechazo:000100:FOL-1',
      externalFolio: 'FOL-1',
      policyId: 'pol-1',
    });
    const receipt2 = makeEntry({
      itemKey: 'rechazo:000100:FOL-2',
      externalFolio: 'FOL-2',
      policyId: 'pol-1',
      followupStatus: 'contactado',
      milestone: 'contacted',
      tone: 'blue',
    });
    const groupMemberPolicyTask = makeEntry({
      itemKey: 'renovacion:000200:2026-12-20',
      category: 'renovacion',
      contactId: 'c-spouse', // different person in the same group
      policyId: 'pol-spouse',
      policyNumber: '000200',
      externalFolio: null,
      shortTag: 'Renueva en 10d',
    });
    const botCase = makeEntry({
      itemKey: 'bot:conv-1',
      category: 'bot',
      contactId: 'c-main',
      policyId: null,
      policyNumber: null,
      externalFolio: null,
      shortTag: 'Te busca',
    });
    const unrelatedClientTask = makeEntry({
      itemKey: 'bot:conv-other',
      category: 'bot',
      contactId: 'c-other',
      policyId: null,
      policyNumber: null,
      externalFolio: null,
      shortTag: 'Te busca',
    });

    const result = partitionClientFollowups(
      [receipt1, receipt2, groupMemberPolicyTask, botCase, unrelatedClientTask],
      'c-main',
      [
        { id: 'pol-1', policy_number: '000100' },
        { id: 'pol-spouse', policy_number: '000200' },
      ],
    );

    expect(result.byPolicyId.get('pol-1')?.map((e) => e.item.itemKey)).toEqual([
      'rechazo:000100:FOL-1',
      'rechazo:000100:FOL-2',
    ]);
    expect(result.byPolicyId.get('pol-spouse')?.map((e) => e.item.itemKey)).toEqual([
      'renovacion:000200:2026-12-20',
    ]);
    expect(result.unlinked.map((e) => e.item.itemKey)).toEqual(['bot:conv-1']);
  });
});

describe('cancelled policy ordering', () => {
  it('prioritizes the most urgent receipt follow-up and ignores unrelated policy follow-ups', () => {
    const policy = { carrier_receipts: [] };
    const pending = makeEntry();
    const contacted = makeEntry({ followupStatus: 'contactado' });
    const attended = makeEntry({ followupStatus: 'atendido' });
    const other = makeEntry({ externalFolio: null, category: 'cancelacion' });
    expect(cancelledPolicyPriority(policy, [attended, pending])).toBe(0);
    expect(cancelledPolicyPriority(policy, [attended, contacted])).toBe(1);
    expect(cancelledPolicyPriority(policy, [attended])).toBe(2);
    expect(cancelledPolicyPriority(policy, [other])).toBe(3);
    expect(cancelledPolicyPriority(policy, [])).toBe(3);
  });
});
