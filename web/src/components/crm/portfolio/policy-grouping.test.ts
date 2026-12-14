import { describe, expect, it } from 'vitest';
import type { PortfolioState } from '@/lib/crm/carrier-status';
import { groupPolicies, type GroupablePolicy } from './policy-grouping';

const ME = 'c-me';

function policy(id: string, state: PortfolioState, contratanteId: string): GroupablePolicy {
  return {
    id,
    cancelled: false,
    end_on: '2027-06-01',
    people: [{ contact_id: contratanteId, role: 'contratante', name: 'Synthetic' }],
    carrier_state: { state, urgencyDays: null, urgencyReason: null, reasonDetail: null },
    carrier_receipts: [],
  };
}

describe('groupPolicies', () => {
  it('puts cancelled in their own group, then family by contratante, else own', () => {
    const groups = groupPolicies({
      policies: [
        policy('own', 'bien', ME),
        policy('family', 'bien', 'c-spouse'),
        policy('cancelled-family', 'cancelada', 'c-spouse'),
      ],
      personId: ME,
      today: '2026-12-13',
      followupsByPolicy: new Map(),
    });
    expect(groups.own.map((p) => p.id)).toEqual(['own']);
    expect(groups.family.map((p) => p.id)).toEqual(['family']);
    expect(groups.cancelled.map((p) => p.id)).toEqual(['cancelled-family']);
  });
});
