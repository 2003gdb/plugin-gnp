// Quálitas Reportes › Pólizas renovadas (`.xls`): old policy -> new policy. PAGO is a word
// (CONTADO, MENSUAL); the vehicle text is cut at 50 characters and has no model year.
import type { ReportParseInput, ReportParseOutput, ReportSpec } from '../../../spec.ts';
import type { CanonicalRenewalObservation } from '../../../types.ts';
import { parseQualitasPolicy } from '../ids.ts';
import { paymentFrequency, readQualitasAsOf } from '../status.ts';
import { END_MARKERS, field } from './fields.ts';
import { buildOutput, collectRows } from './output.ts';
import { renewalObservation } from './renewal-base.ts';
import { date, ident, requiredText, text, textOrNull, type RowCtx } from './row-read.ts';
import type { TableRow } from '../../../core/table.ts';

function buildRenewed(ctx: RowCtx, input: ReportParseInput): CanonicalRenewalObservation | null {
  const policyNumber = ident(ctx, 'policyNumber', parseQualitasPolicy);
  const name = requiredText(ctx, 'clientName');
  const endDate = date(ctx, 'endDate');
  const renewedRaw = text(ctx, 'renewedPolicy');
  const renewed = renewedRaw === '' ? null : ident(ctx, 'renewedPolicy', parseQualitasPolicy);
  if (policyNumber === null || name === null || endDate === null) return null;
  if (renewedRaw !== '' && renewed === null) return null;
  return renewalObservation(ctx, input, {
    policyNumber,
    policyholderName: name,
    coverageEndDate: endDate,
    status: 'renovada',
    rawCarrierStatus: 'RENOVADA',
    vehicleDescription: textOrNull(ctx, 'vehicle'),
    paymentFrequency: paymentFrequency(text(ctx, 'payment')),
    renewedPolicyNumber: renewed,
    extra: { plan: textOrNull(ctx, 'plan') },
  });
}

function parseRenewed(input: ReportParseInput): ReportParseOutput {
  const { items, rowErrors, skippedRows } = collectRows(input.rows, (row: TableRow, errors) =>
    buildRenewed({ row, indices: input.indices, errors }, input),
  );
  return buildOutput({ renewals: items, rowErrors, skippedRows });
}

export const qualitasRenewedReport: ReportSpec = {
  kind: 'renewals',
  sourceReport: 'qualitas_renovadas',
  title: 'Pólizas renovadas',
  screen: 'Reportes › Pólizas renovadas',
  recommended: true,
  files: ['xls'],
  fields: [
    field('policyNumber', 'POLIZA ANTERIOR'),
    field('endDate', 'FECHA VENCIMIENTO'),
    field('vehicle', 'AUTOMOVIL MODELO'),
    field('clientName', 'NOMBRE ASEGURADO'),
    field('plan', 'PLAN'),
    field('payment', 'PAGO'),
    field('renewedPolicy', 'POLIZA RENOVADA'),
  ],
  sheet: {
    headerStart: 'POLIZA ANTERIOR',
    endMarkers: END_MARKERS,
    readAsOf: readQualitasAsOf,
    dataColumns: [3, 5, 7, 9, 11, 13, 15],
  },
  parse: parseRenewed,
};
