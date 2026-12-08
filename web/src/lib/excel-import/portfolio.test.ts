import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { assignPhones, draftContact, groupPeople } from './build';
import { buildPortfolio } from './portfolio';
import { fromRfc } from './portfolio-values';
import { normKey, parseSheet, type SourceRow } from './sheet';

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

  it('builds Vida and GMM policies without creating a vehicle when the row has no car data', () => {
    const multiLineRows = [
      row('GNP', 2, {
        ...person({ nombre: 'SOFIA', rfc: 'PELS850202AB3' }),
        RAMO: 'Vida',
        'POLIZA ACTUAL': 'VIDA-101',
        'FECHA DE INICIO': '2026-04-01',
        'FECHA DE FINAL': '2027-04-01',
        'PRIMA TOTAL': '$8,500.00',
      }),
      row('GNP', 3, {
        ...person({ nombre: 'SOFIA', rfc: 'PELS850202AB3' }),
        RAMO: 'GMM',
        'POLIZA ACTUAL': 'GMM-202',
        'FECHA DE INICIO': '2026-04-01',
        'FECHA DE FINAL': '2027-04-01',
        'PRIMA TOTAL': '$24,000.00',
      }),
    ];
    const multiDrafts = assignPhones(
      groupPeople(multiLineRows).map((g) =>
        draftContact(g, { batch: 'b2', fileSha256: 'y', today: '2026-12-01' }),
      ),
      new Set(),
    );
    const built = buildPortfolio(multiLineRows, multiDrafts, {
      batch: 'portfolio-multiline-test',
      contactsBatch: 'b2',
      today: '2026-12-01',
    });
    expect(built.counts.cellsInFields + built.counts.cellsInExtra).toBe(built.counts.cells);
    expect(built.payload.vehicles).toEqual([]);
    expect(built.payload.policies).toHaveLength(2);
    expect(built.payload.policies[0]).toMatchObject({
      vehicle: null,
      fields: { line: 'vida', policy_number: 'VIDA-101' },
    });
    expect(built.payload.policies[1]).toMatchObject({
      vehicle: null,
      fields: { line: 'gastos_medicos', policy_number: 'GMM-202' },
    });
  });

  it('preserves 14-digit Luhn-valid GNP policy numbers from parsed sheets without false card redaction', () => {
    const gnpPolicy14 = '40000000000002';
    const gnpPrevious14 = '38000000000006';
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('GNP');
    ws.addRow(['AGENTE']);
    ws.addRow(['ESTRUCTURA']);
    ws.addRow([]);
    ws.addRow([
      'NOMBRE TIT',
      'PATERNO TIT',
      'MATERNO TIT',
      'R.F.C. TIT',
      'TEL.',
      'POLIZA ACTUAL',
      'POLIZA ANTERIOR',
      'FECHA DE INICIO',
      'FECHA DE FINAL',
      'OBSERVACIONES',
    ]);
    ws.addRow([
      'ELENA',
      'PEREZ',
      'LOPEZ',
      'PELE880101AB4',
      '5512345678',
      gnpPolicy14,
      gnpPrevious14,
      '2026-04-01',
      '2027-04-01',
      `POLIZA ANTERIOR ${gnpPrevious14}`,
    ]);
    const parsed = parseSheet(ws);
    expect(parsed.redactedCells).toBe(0);
    const parsedDrafts = assignPhones(
      groupPeople(parsed.records).map((g) =>
        draftContact(g, { batch: 'b3', fileSha256: 'z', today: '2026-12-01' }),
      ),
      new Set(),
    );
    const built = buildPortfolio(parsed.records, parsedDrafts, {
      batch: 'portfolio-gnp-14-test',
      contactsBatch: 'b3',
      today: '2026-12-01',
    });
    expect(built.payload.policies).toHaveLength(1);
    expect(built.payload.policies[0]?.fields).toMatchObject({
      policy_number: gnpPolicy14,
      previous_policy_number: gnpPrevious14,
      observations: `POLIZA ANTERIOR ${gnpPrevious14}`,
    });
    expect(notes(built.payload.policies[0]?.fields['review_notes'])).not.toMatch(/tarjeta/);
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
