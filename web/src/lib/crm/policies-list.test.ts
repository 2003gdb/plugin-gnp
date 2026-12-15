import { describe, expect, it } from 'vitest';
import { EMPTY_CARRIER_SNAPSHOT } from './carrier-status';
import { parseListQuery } from './list-query';
import { buildPolicyRows, filterPolicyRows, type RawPolicy } from './policies-list';

const TODAY = '2026-12-10';

const contact = {
  id: 'c1',
  name: 'Ana López',
  phone: '+525511112222',
  wa_id: null,
  client_type: 'cliente' as const,
  search_text: 'ana lopez pela800101ab1',
};

function policy(over: Partial<RawPolicy>): RawPolicy {
  return {
    id: 'p1',
    insurer: 'GNP',
    line: 'autos',
    policy_number: '0001234',
    previous_policy_number: null,
    renewal_policy_number: null,
    end_on: '2027-06-01',
    cancelled: false,
    cancel_ot: null,
    cancel_date: null,
    policy_people: [{ contacts: contact }],
    ...over,
  };
}

describe('buildPolicyRows', () => {
  it('gives one row per current policy with its client, state and end date', () => {
    const rows = buildPolicyRows(
      [policy({}), policy({ id: 'p2', insurer: 'Quálitas', line: 'vida', end_on: '2026-12-20' })],
      { snapshot: EMPTY_CARRIER_SNAPSHOT, today: TODAY },
    );
    expect(rows.map((r) => r.id)).toEqual(['p2', 'p1']); // the one ending soonest first
    expect(rows[0]).toMatchObject({
      contactId: 'c1',
      clientName: 'Ana López',
      insurer: 'Quálitas',
      line: 'vida',
      state: 'por_renovar',
      endOn: '2026-12-20',
    });
    expect(rows[1]?.state).toBe('bien');
  });

  it('leaves out a term that was already renewed and a policy without contratante', () => {
    const rows = buildPolicyRows(
      [
        policy({ id: 'old', policy_number: 'A1', end_on: '2026-01-01' }),
        policy({ id: 'new', policy_number: 'A2', previous_policy_number: 'A1' }),
        policy({ id: 'orphan', policy_number: 'B1', policy_people: [] }),
      ],
      { snapshot: EMPTY_CARRIER_SNAPSHOT, today: TODAY },
    );
    expect(rows.map((r) => r.id)).toEqual(['new']);
  });

  it('finds policies by client name, RFC or policy number, ignoring accents', () => {
    const raw = [policy({}), policy({ id: 'p2', policy_number: '999' })];
    const find = (q: string) =>
      buildPolicyRows(raw, { snapshot: EMPTY_CARRIER_SNAPSHOT, today: TODAY, q }).map((r) => r.id);
    expect(find('lópez')).toEqual(['p1', 'p2']);
    expect(find('PELA800101')).toEqual(['p1', 'p2']);
    expect(find('999')).toEqual(['p2']);
    expect(find('nadie')).toEqual([]);
  });

  it('finds a client despite a typo and puts the closest name first', () => {
    const person = (id: string, name: string) => ({
      ...contact,
      id,
      name,
      phone: null,
      search_text: name.toLowerCase(),
    });
    const raw = [
      policy({ id: 'pa', policy_people: [{ contacts: person('c2', 'Maria Soto') }] }),
      policy({ id: 'pb', policy_people: [{ contacts: person('c3', 'Mario Soto') }] }),
      policy({ id: 'pc', policy_people: [{ contacts: person('c4', 'Juan Perez') }] }),
    ];
    const find = (q: string) =>
      buildPolicyRows(raw, { snapshot: EMPTY_CARRIER_SNAPSHOT, today: TODAY, q }).map((r) => r.id);
    expect(find('mario')).toEqual(['pb', 'pa']); // exact first, one typo after, no Juan
    expect(find('marai soto')).toContain('pa');
    expect(find('Mario Sotto')).toEqual(['pb', 'pa']);
  });
});

describe('filterPolicyRows', () => {
  const rows = buildPolicyRows(
    [policy({}), policy({ id: 'p2', insurer: 'Quálitas', line: 'vida', end_on: '2026-12-20' })],
    { snapshot: EMPTY_CARRIER_SNAPSHOT, today: TODAY },
  );
  const ids = (params: Record<string, string>) =>
    filterPolicyRows(rows, parseListQuery({ vista: 'polizas', ...params })).map((r) => r.id);

  it('narrows by insurer, ramo, estado and client stage', () => {
    expect(ids({})).toEqual(['p2', 'p1']);
    expect(ids({ aseguradora: 'GNP' })).toEqual(['p1']);
    expect(ids({ ramo: 'vida' })).toEqual(['p2']);
    expect(ids({ estado: 'bien' })).toEqual(['p1']);
    expect(ids({ tipo: 'prospecto' })).toEqual([]);
  });
});
