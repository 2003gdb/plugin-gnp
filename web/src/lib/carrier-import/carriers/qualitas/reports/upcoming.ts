// Quálitas Reportes › Pólizas por vencer (`.xls`). Each record takes two rows:
// row A has the date, 18-digit key, client and vehicle; row B has the address, coverage and
// model year. The parser reads raw sheet columns because the two rows share columns.
import type { TableRow } from '../../../core/table.ts';
import type { ReportParseInput, ReportParseOutput, ReportSpec } from '../../../spec.ts';
import type { CanonicalRenewalObservation, RowError } from '../../../types.ts';
import { parseQualitasPolicyKey } from '../ids.ts';
import { coverageName, paymentFrequency, readQualitasAsOf } from '../status.ts';
import { END_MARKERS, field } from './fields.ts';
import { buildOutput } from './output.ts';
import { renewalObservation } from './renewal-base.ts';
import { date, requiredText, text, textOrNull, type RowCtx } from './row-read.ts';

/** Raw sheet column of each value; row B repeats columns 15 and 17 with other meanings. */
const COLUMNS: ReadonlyMap<string, number> = new Map([
  ['endDate', 1],
  ['policyKey', 3],
  ['payment', 5],
  ['clientCode', 7],
  ['clientName', 11],
  ['vehicle', 17],
  ['coverage', 15],
  ['modelYear', 17],
]);

const isFirstRow = (row: TableRow): boolean => (row.values[3] ?? '').trim() !== '';

interface UpcomingRecord {
  readonly first: TableRow;
  readonly second: TableRow | null;
  readonly input: ReportParseInput;
  readonly errors: RowError[];
}

function buildUpcoming(record: UpcomingRecord): CanonicalRenewalObservation | null {
  const { first, second, input, errors } = record;
  const ctx: RowCtx = { row: first, indices: COLUMNS, errors };
  const key = parseQualitasPolicyKey(text(ctx, 'policyKey'));
  if (!key.ok) errors.push({ row: first.rowNumber, column: 'policyKey', code: key.code });
  const name = requiredText(ctx, 'clientName');
  const endDate = date(ctx, 'endDate');
  if (!key.ok || name === null || endDate === null) return null;
  const secondCtx: RowCtx | null =
    second === null ? null : { row: second, indices: COLUMNS, errors };
  const coverage = secondCtx === null ? '' : text(secondCtx, 'coverage');
  return renewalObservation(ctx, input, {
    policyNumber: key.value.policy,
    policyholderName: name,
    coverageEndDate: endDate,
    status: 'por_renovar',
    rawCarrierStatus: 'POR VENCER',
    vehicleDescription: textOrNull(ctx, 'vehicle'),
    paymentFrequency: paymentFrequency(text(ctx, 'payment')),
    extra: {
      endorsement: key.value.endorsement,
      client_code: textOrNull(ctx, 'clientCode'),
      model_year: secondCtx === null ? null : textOrNull(secondCtx, 'modelYear'),
      coverage: coverage === '' ? null : coverageName(coverage),
    },
  });
}

function parseUpcoming(input: ReportParseInput): ReportParseOutput {
  const renewals: CanonicalRenewalObservation[] = [];
  const rowErrors: RowError[] = [];
  let skippedRows = 0;
  const { rows } = input;
  for (let i = 0; i < rows.length; i += 1) {
    const first = rows[i];
    if (first === undefined) continue;
    if (!isFirstRow(first)) {
      skippedRows += 1;
      rowErrors.push({ row: first.rowNumber, column: 'policyKey', code: 'orphan_row' });
      continue;
    }
    const next = rows[i + 1];
    const second = next !== undefined && !isFirstRow(next) ? next : null;
    if (second !== null) i += 1;
    const errors: RowError[] = [];
    const renewal = buildUpcoming({ first, second, input, errors });
    if (renewal === null || errors.length > 0) {
      rowErrors.push(...errors);
      skippedRows += 1;
    } else {
      renewals.push(renewal);
    }
  }
  return buildOutput({ renewals, rowErrors, skippedRows });
}

export const qualitasUpcomingReport: ReportSpec = {
  kind: 'renewals',
  sourceReport: 'qualitas_por_vencer',
  title: 'Pólizas por vencer',
  screen: 'Reportes › Pólizas por vencer',
  recommended: true,
  files: ['xls'],
  fields: [
    field('endDate', 'POLIZA VENCE'),
    field('policyKey', 'NUMERO'),
    field('payment', 'F.PAG'),
    field('group', 'ASEGURADO'),
    field('clientCode', 'CODIGO DOMICILIO - TELEFONO'),
    field('clientName', 'NOMBRE'),
    field('group2', 'VEHICULO'),
    field('coverage', 'CLAVE COBER'),
    field('vehicle', 'DESCRIPCION MODELO'),
    field('claims', 'NUM/STRO'),
  ],
  sheet: { headerStart: 'POLIZA', endMarkers: END_MARKERS, readAsOf: readQualitasAsOf },
  parse: parseUpcoming,
};
