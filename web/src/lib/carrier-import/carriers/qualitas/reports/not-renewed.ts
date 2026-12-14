// Quálitas Reportes › Pólizas no renovadas (`.xls`). POLIZA is the 18-digit key
// (ramo + policy + endorsement); MOTIVO and COMPETENCIA are often empty.
import type { TableRow } from '../../../core/table.ts';
import type { ReportParseInput, ReportParseOutput, ReportSpec } from '../../../spec.ts';
import type { CanonicalRenewalObservation } from '../../../types.ts';
import { parseQualitasPolicyKey } from '../ids.ts';
import { readQualitasAsOf } from '../status.ts';
import { END_MARKERS, field } from './fields.ts';
import { buildOutput, collectRows } from './output.ts';
import { renewalObservation } from './renewal-base.ts';
import { date, requiredText, text, textOrNull, type RowCtx } from './row-read.ts';

function buildNotRenewed(
  ctx: RowCtx,
  input: ReportParseInput,
): CanonicalRenewalObservation | null {
  const key = parseQualitasPolicyKey(text(ctx, 'policyKey'));
  if (!key.ok) ctx.errors.push({ row: ctx.row.rowNumber, column: 'policyKey', code: key.code });
  const name = requiredText(ctx, 'clientName');
  const endDate = date(ctx, 'endDate');
  if (!key.ok || name === null || endDate === null) return null;
  return renewalObservation(ctx, input, {
    policyNumber: key.value.policy,
    policyholderName: name,
    coverageEndDate: endDate,
    status: 'cancelada_no_renovable',
    rawCarrierStatus: 'NO RENOVADA',
    rejectionReason: textOrNull(ctx, 'reason'),
    extra: {
      endorsement: key.value.endorsement,
      vin: textOrNull(ctx, 'vin'),
      competitor: textOrNull(ctx, 'competitor'),
    },
  });
}

function parseNotRenewed(input: ReportParseInput): ReportParseOutput {
  const { items, rowErrors, skippedRows } = collectRows(input.rows, (row: TableRow, errors) =>
    buildNotRenewed({ row, indices: input.indices, errors }, input),
  );
  return buildOutput({ renewals: items, rowErrors, skippedRows });
}

export const qualitasNotRenewedReport: ReportSpec = {
  kind: 'renewals',
  sourceReport: 'qualitas_no_renovadas',
  title: 'Pólizas no renovadas',
  screen: 'Reportes › Pólizas no renovadas',
  recommended: true,
  files: ['xls'],
  fields: [
    field('policyKey', 'POLIZA'),
    field('totalPremium', 'PRIMA TOTAL'),
    field('clientName', 'NOMBRE ASEGURADO'),
    field('vin', 'NUMERO SERIE'),
    field('endDate', 'F.VENCIMIENTO'),
    field('reason', 'MOTIVO'),
    field('competitor', 'COMPETENCIA'),
  ],
  sheet: {
    headerStart: 'POLIZA',
    endMarkers: END_MARKERS,
    readAsOf: readQualitasAsOf,
    dataColumns: [3, 5, 7, 9, 11, 13, 15],
  },
  parse: parseNotRenewed,
};
