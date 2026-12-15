import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PolicyListRow } from '@/lib/crm/policies-list';
import { PoliciesTable, policySummary } from './policies-table';

function makePolicy(overrides: Partial<PolicyListRow> = {}): PolicyListRow {
  return {
    id: 'p1',
    contactId: 'c1',
    clientName: 'Sofía Mendoza',
    phone: '+525599001122',
    waId: null,
    clientType: 'cliente',
    number: '0000123456',
    line: 'gastos_medicos',
    insurer: 'GNP',
    state: 'bien',
    urgencyRank: 100,
    urgencyDays: 200,
    urgencyReason: null,
    endOn: '2027-06-01',
    cancelled: false,
    ...overrides,
  };
}

const render = (policies: PolicyListRow[]) =>
  renderToStaticMarkup(
    createElement(PoliciesTable, {
      policies,
      hrefFor: (id) => `/clientes?vista=polizas&cliente=${id}`,
      openId: null,
      onOpen: vi.fn(),
      onPrefetch: vi.fn(),
    }),
  );

describe('PoliciesTable', () => {
  it('shows client, number without zeros and its copy button, ramo, insurer, state and end date', () => {
    const html = render([makePolicy()]);
    expect(html.indexOf('Cliente')).toBeLessThan(html.indexOf('Vence'));
    expect(html).toContain('Sofía Mendoza');
    expect(html).not.toContain('+52 55 9900 1122');
    expect(html).toContain('123456');
    expect(html).not.toContain('0000123456');
    expect(html).toContain('aria-label="Copiar póliza 123456"');
    expect(html).toContain('Gastos médicos');
    expect(html).toContain('GNP');
    expect(html).toContain('Bien');
    expect(html).toContain('href="/clientes?vista=polizas&amp;cliente=c1"');
  });

  it('shows no copy button when the policy has no number', () => {
    expect(render([makePolicy({ number: null })])).not.toContain('Copiar póliza');
  });
});

describe('policySummary', () => {
  it('builds the panel header of a client opened from the Pólizas tab', () => {
    const rows = [makePolicy(), makePolicy({ id: 'p2', insurer: 'Quálitas' })];
    expect(policySummary(rows, 'c1')).toMatchObject({
      id: 'c1',
      name: 'Sofía Mendoza',
      insurers: ['GNP', 'Quálitas'],
    });
    expect(policySummary(rows, 'otro')).toBeUndefined();
  });
});

describe('cancellation tag', () => {
  const cancelled = { state: 'cancelada' as const, urgencyReason: 'Cancelada' };

  it('says "Cancelación reportada" until the agent confirms the cancellation', () => {
    const html = render([makePolicy(cancelled)]);
    expect(html).toContain('Cancelación reportada');
  });

  it('says "Cancelada" once the agent confirmed it', () => {
    const html = render([makePolicy({ ...cancelled, cancelled: true })]);
    expect(html).toContain('Cancelada');
    expect(html).not.toContain('Cancelación reportada');
  });
});
