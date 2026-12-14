// Quálitas Reportes › Pólizas canceladas (`.xls`, one row per policy). F. EMISIÓN is the
// cancellation date; ENDOSO ORIGINAL is the cancellation endorsement; premiums are negative.
import { normalizeNameKey } from '../../../core/values.ts';
import type { ReportParseInput, ReportParseOutput, ReportSpec } from '../../../spec.ts';
import type { CanonicalPolicyCancellationObservation } from '../../../types.ts';
import { parseQualitasEndorsement, parseQualitasPolicy } from '../ids.ts';
import { paymentFrequency, readQualitasAsOf } from '../status.ts';
import { END_MARKERS, field } from './fields.ts';
import { buildOutput, collectRows } from './output.ts';
import { date, ident, money, requiredText, text, textOrNull, type RowCtx } from './row-read.ts';
import type { TableRow } from '../../../core/table.ts';

function buildCancellation(ctx: RowCtx): CanonicalPolicyCancellationObservation | null {
  const policyNumber = ident(ctx, 'policyNumber', parseQualitasPolicy);
  const endorsement = ident(ctx, 'endorsement', parseQualitasEndorsement);
  const clientName = requiredText(ctx, 'clientName');
  const cancelledOn = date(ctx, 'cancelledOn');
  const premium = money(ctx, 'totalPremium');
  if (policyNumber === null || endorsement === null || clientName === null) return null;
  if (cancelledOn === null || premium === null) return null;
  return {
    carrier: 'qualitas',
    reportKind: 'policy_cancellations',
    policyNumber,
    clientName,
    clientNameKey: normalizeNameKey(clientName),
    cancelledOn,
    causeCode: textOrNull(ctx, 'causeCode'),
    causeText: textOrNull(ctx, 'causeText'),
    premiumCentavos: premium.centavos,
    currency: premium.currency,
    paymentFrequency: paymentFrequency(text(ctx, 'payment')),
    sourceRowNumber: ctx.row.rowNumber,
    extra: { endorsement },
  };
}

function parseCancelled(input: ReportParseInput): ReportParseOutput {
  const { items, rowErrors, skippedRows } = collectRows(input.rows, (row: TableRow, errors) =>
    buildCancellation({ row, indices: input.indices, errors }),
  );
  return buildOutput({ policyCancellations: items, rowErrors, skippedRows });
}

export const qualitasCancelledReport: ReportSpec = {
  kind: 'policy_cancellations',
  sourceReport: 'qualitas_canceladas',
  title: 'Pólizas canceladas',
  screen: 'Reportes › Pólizas canceladas',
  recommended: true,
  files: ['xls'],
  fields: [
    field('day', 'DIA'),
    field('lineOfBusiness', 'RAMO'),
    field('policyNumber', 'POLIZA'),
    field('endorsement', 'ENDOSO ORIGINAL'),
    field('modifiedEndorsement', 'ENDOSO MODIF.'),
    field('currencyCode', 'MONEDA'),
    field('cancelledOn', 'F. EMISION'),
    field('payment', 'FORMA PAGO'),
    field('netPremium', 'PRIMA NETA'),
    field('totalPremium', 'PRIMA TOTAL'),
    field('clientName', 'ASEGURADO'),
    field('causeCode', 'CAUSA'),
    field('causeText', 'OBSERVACIONES'),
  ],
  sheet: {
    headerStart: 'DIA',
    endMarkers: END_MARKERS,
    readAsOf: readQualitasAsOf,
    dataColumns: [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 25, 26],
  },
  parse: parseCancelled,
};
