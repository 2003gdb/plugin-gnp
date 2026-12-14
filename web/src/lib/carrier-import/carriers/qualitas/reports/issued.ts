// Quálitas Reportes › Pólizas emitidas (`.xls`): one row per policy or endorsement issued.
// `Endoso 000000` is the base policy; others are endorsements (Sin Prima, Rehabilitacion...).
// The report has no end date, so none is inferred from the start.
import { normalizeLine, normalizeNameKey } from '../../../core/values.ts';
import type { TableRow } from '../../../core/table.ts';
import type { ReportParseInput, ReportParseOutput, ReportSpec } from '../../../spec.ts';
import type { CanonicalIssuedPolicyObservation } from '../../../types.ts';
import { parseQualitasEndorsement, parseQualitasPolicy } from '../ids.ts';
import { readQualitasAsOf } from '../status.ts';
import { END_MARKERS, field } from './fields.ts';
import { buildOutput, collectRows } from './output.ts';
import { date, ident, money, requiredText, text, type RowCtx } from './row-read.ts';

function buildIssued(ctx: RowCtx): CanonicalIssuedPolicyObservation | null {
  const policyNumber = ident(ctx, 'policyNumber', parseQualitasPolicy);
  const endorsement = ident(ctx, 'endorsement', parseQualitasEndorsement);
  const clientName = requiredText(ctx, 'clientName');
  const issuedOn = date(ctx, 'issuedOn');
  const startOn = date(ctx, 'startOn');
  const premium = money(ctx, 'totalPremium');
  if (policyNumber === null || endorsement === null || clientName === null) return null;
  if (issuedOn === null || startOn === null || premium === null) return null;

  const rawLine = text(ctx, 'lineOfBusiness');
  const extra: Record<string, string> = {};
  for (const [key, value] of [
    ['tipo_operacion', text(ctx, 'operationType')],
    ['usuario', text(ctx, 'user')],
  ] as const) {
    if (value !== '') extra[key] = value;
  }
  return {
    carrier: 'qualitas',
    reportKind: 'issued_policies',
    policyNumber,
    endorsement,
    clientName,
    clientNameKey: normalizeNameKey(clientName),
    lineOfBusiness: rawLine === '04' ? 'autos' : normalizeLine(rawLine),
    issuedOn,
    startOn,
    totalPremiumCentavos: premium.centavos,
    currency: premium.currency,
    sourceRowNumber: ctx.row.rowNumber,
    extra,
  };
}

function parseIssued(input: ReportParseInput): ReportParseOutput {
  const { items, rowErrors, skippedRows } = collectRows(input.rows, (row: TableRow, errors) =>
    buildIssued({ row, indices: input.indices, errors }),
  );
  return buildOutput({ issuedPolicies: items, rowErrors, skippedRows });
}

export const qualitasIssuedReport: ReportSpec = {
  kind: 'issued_policies',
  sourceReport: 'qualitas_emitidas',
  title: 'Pólizas emitidas',
  screen: 'Reportes › Pólizas emitidas',
  recommended: true,
  files: ['xls'],
  fields: [
    field('currencyCode', 'MONEDA'),
    field('clientName', 'NOMBRE ASEGURADO'),
    field('lineOfBusiness', 'RAMO'),
    field('policyNumber', 'POLIZA'),
    field('endorsement', 'ENDOSO'),
    field('issuedOn', 'FECHA EMISION'),
    field('startOn', 'VIGENCIA DESDE'),
    field('totalPremium', 'PRIMA TOTAL'),
    field('operationType', 'TIPO OPERACION'),
    field('user', 'USUARIO'),
  ],
  sheet: {
    headerStart: 'MONEDA',
    endMarkers: END_MARKERS,
    readAsOf: readQualitasAsOf,
    dataColumns: [1, 3, 7, 9, 11, 13, 15, 17, 19, 21],
  },
  parse: parseIssued,
};
