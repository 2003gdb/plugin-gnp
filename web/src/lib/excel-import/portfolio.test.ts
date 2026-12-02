import { describe, expect, it } from 'vitest';
import { assignPhones, draftContact, groupPeople } from './build';
import { buildPortfolio } from './portfolio';
import { fromRfc } from './portfolio-values';
import { normKey, type SourceRow } from './sheet';

// Synthetic rows shaped like an agent's Excel. No real person.
function row(sheet: string, n: number, cells: Record<string, string>): SourceRow {
  return {
    sheet,
    row: n,
    cells: Object.entries(cells).map(([title, value], i) => ({
      col: String.fromCharCode(65 + i),
      key: normKey(title),
      title,
      value,
      formula: null,
    })),
  };
}

const person = (p: { nombre: string; rfc: string }): Record<string, string> => ({
  'NOMBRE TIT': p.nombre,
  'PATERNO TIT': 'PEREZ',
  'MATERNO TIT': 'LOPEZ',
  'R.F.C. TIT': p.rfc,
  'TEL.': '5511111111',
  'E-MAIL': `${p.nombre.toLowerCase()}@example.com`,
  'C.P.': '6600',
});
const notes = (v: unknown): string => JSON.stringify(v);

const rows = [
  row('GNP', 6, {
    ...person({ nombre: 'ANA', rfc: 'PELA800101AB1' }),
    'POLIZA ACTUAL': '111',
    'NUMERO DE POLIZA': '111',
    SERIE: '3N1AB7AP0KY000001',
    PLACAS: 'ABC123',
    'FECHA DE INICIO': '2026-03-01',
    'FECHA DE FINAL': '2027-03-01',
    'PRIMA TOTAL': '$15,763.00',
  }),
  row('GNP', 7, {
    ...person({ nombre: 'ANA', rfc: 'PELA800101AB1' }),
    'POLIZA ACTUAL': '100',
    SERIE: '3N1AB7AP0KY000001',
    'FECHA DE INICIO': '2025-03-01',
    'FECHA DE FINAL': '2026-03-01',
    'FECHA DE PAGO': 'PENDIENTE',
  }),
  row('QUALITAS', 9, {
    ...person({ nombre: 'LUIS', rfc: 'PELU900101AB2' }),
    'POLIZA ACTUAL': '333',
    SERIE: '3VWFE21C04M000002',
    'FECHA DE INICIO': '2026-05-01',
    'FECHA DE FINAL': '2027-05-01',
    'CONDUCTOR HABITUAL': 'MARIA SOFIA GOMEZ RUIZ',
    'NOMBRE COMPLETO DEL ASEGURADO': 'LUIS PEREZ LOPEZ',
  }),
  row('QUALITAS', 10, {
    'POLIZA ACTUAL': '',
    SERIE: 'XYZ',
    'CONDUCTOR HABITUAL': 'MENOR 25 AÑOS',
    OFICINA: 'CENTRO',
  }),
];
const drafts = assignPhones(
  groupPeople(rows).map((g) =>
    draftContact(g, { batch: 'b', fileSha256: 'x', today: '2026-12-01' }),
  ),
  new Set(),
);
const { payload, counts } = buildPortfolio(rows, drafts, {
  batch: 'portfolio-test',
  contactsBatch: 'b',
  today: '2026-12-01',
});

describe('buildPortfolio', () => {
  it('keeps every cell: in a field or in the policy extra', () => {
    expect(counts.cellsInFields + counts.cellsInExtra).toBe(counts.cells);
    expect(counts.cells).toBe(rows.reduce((n, r) => n + r.cells.length, 0));
  });

  it('makes one policy per row and one car per serie', () => {
    expect(payload.policies).toHaveLength(4);
    expect(payload.vehicles).toHaveLength(3);
    const ana = payload.policies.filter((p) => p.ref.startsWith('p:GNP'));
    expect(new Set(ana.map((p) => p.vehicle)).size).toBe(1);
  });

  it('reads money and dates, and keeps what does not read in extra with a note', () => {
    const p6 = payload.policies.find((p) => p.ref === 'p:GNP!6');
    expect(p6?.fields['total_premium']).toBe(15763);
    expect(p6?.fields['extra']).toMatchObject({ 'NUMERO DE POLIZA': '111' });
    const p7 = payload.policies.find((p) => p.ref === 'p:GNP!7');
    expect(p7?.fields['payment_date']).toBeNull();
    expect(p7?.fields['extra']).toMatchObject({ 'FECHA DE PAGO': 'PENDIENTE' });
    expect(notes(p7?.fields['review_notes'])).toMatch(/FECHA DE PAGO/);
  });

  it('groups people sharing a phone under the one who kept the WhatsApp', () => {
    const luis = drafts.find((d) => d.name.startsWith('LUIS'));
    const ana = drafts.find((d) => d.name.startsWith('ANA'));
    expect(luis?.wa_id).not.toBeNull();
    expect(payload.groups).toContainEqual({ member: ana?.importKey, main: luis?.importKey });
  });

  it('adds a named driver as a new group member, and the titular again only as a role', () => {
    const p9 = payload.policies.find((p) => p.ref === 'p:QUALITAS!9');
    expect(p9?.people.map((p) => p.role).sort()).toEqual(['asegurado', 'conductor', 'contratante']);
    expect(payload.new_people).toEqual([
      { ref: 'persona:QUALITAS!9:conductor', name: 'MARIA SOFIA GOMEZ RUIZ' },
    ]);
  });

  it('turns a row without a name into a policy without contratante, and its contact goes away', () => {
    const p10 = payload.policies.find((p) => p.ref === 'p:QUALITAS!10');
    expect(p10?.people).toEqual([]);
    expect(payload.drop_contacts).toHaveLength(1);
    expect(notes(p10?.fields['review_notes'])).toMatch(/sin contratante/);
    expect(notes(p10?.fields['review_notes'])).toMatch(/no parece nombre/);
    expect(p10?.fields['extra']).toEqual({ 'CONDUCTOR HABITUAL': 'MENOR 25 AÑOS' });
    expect(p10?.fields['agent_info']).toEqual({ OFICINA: 'CENTRO' });
  });

  it('fills the person from the newest row, with the postal code leading zero back', () => {
    const ana = payload.people.find((p) => p.fields['first_names'] === 'ANA');
    expect(ana?.fields).toMatchObject({
      last_name_1: 'PEREZ',
      last_name_2: 'LOPEZ',
      postal_code: '06600',
      person_type: 'fisica',
      birth_date: '1980-01-01',
      phone: '5511111111',
    });
  });
});

describe('fromRfc', () => {
  it('reads type and birth date, choosing the century that makes an adult', () => {
    expect(fromRfc('PELA800101AB1', '2026-12-01')).toEqual({
      personType: 'fisica',
      birthDate: '1980-01-01',
    });
    expect(fromRfc('PELA050101', '2026-12-01')).toEqual({
      personType: 'fisica',
      birthDate: '2005-01-01',
    });
    expect(fromRfc('PELA150101AB1', '2026-12-01').birthDate).toBe('1915-01-01');
    expect(fromRfc('ABC800101AB1', '2026-12-01')).toEqual({ personType: 'moral', birthDate: null });
    expect(fromRfc('PELA801301AB1', '2026-12-01').birthDate).toBeNull();
  });
});
