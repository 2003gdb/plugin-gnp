// Column layout shared by the three GNP Cobranza CSV reports (pending, paid, cancelled).
import { looksLikeDate, looksLikeMoney } from '../../../core/values.ts';
import type { FieldSpec } from '../../../spec.ts';
import { looksLikeGnpFolio, looksLikeGnpPolicy } from '../ids.ts';

export const RECEIPT_PREFIX_FIELDS: readonly FieldSpec[] = [
  {
    canonicalField: 'policyNumber',
    exactHeader: 'NO. DE POLIZA',
    aliases: [
      'NO DE POLIZA',
      'NO. POLIZA',
      'NO POLIZA',
      'NUMERO DE POLIZA',
      'NUM. POLIZA',
      'POLIZA',
    ],
    critical: true,
    matches: looksLikeGnpPolicy,
  },
  {
    canonicalField: 'lineOfBusiness',
    exactHeader: 'RAMO',
    aliases: ['LINEA', 'LINEA DE NEGOCIO', 'PRODUCTO'],
    critical: false,
  },
  {
    canonicalField: 'clientName',
    exactHeader: 'NOMBRE DE CLIENTE',
    aliases: ['NOMBRE DEL CLIENTE', 'CLIENTE', 'ASEGURADO', 'CONTRATANTE'],
    critical: true,
  },
  {
    canonicalField: 'folio',
    exactHeader: 'NO. DE RECIBO/ FOLIO',
    aliases: [
      'NO. DE RECIBO / FOLIO',
      'NO DE RECIBO/ FOLIO',
      'NO. DE RECIBO',
      'RECIBO/FOLIO',
      'FOLIO',
      'FOLIO DE RECIBO',
      'RECIBO',
    ],
    critical: true,
    matches: looksLikeGnpFolio,
  },
];

export const RECEIPT_MIDDLE_FIELDS: readonly FieldSpec[] = [
  {
    canonicalField: 'amount',
    exactHeader: 'MONTO',
    aliases: ['IMPORTE', 'PRIMA', 'TOTAL', 'MONTO TOTAL', 'IMPORTE TOTAL'],
    critical: true,
    matches: looksLikeMoney,
  },
  {
    canonicalField: 'periodStart',
    exactHeader: 'PERIODO DESDE',
    aliases: ['DESDE', 'INICIO PERIODO', 'VIGENCIA DESDE'],
    critical: false,
    matches: looksLikeDate,
  },
  {
    canonicalField: 'periodEnd',
    exactHeader: 'PERIODO HASTA',
    aliases: ['HASTA', 'FIN PERIODO', 'VIGENCIA HASTA'],
    critical: false,
    matches: looksLikeDate,
  },
  {
    canonicalField: 'channel',
    exactHeader: 'CONDUCTO',
    aliases: ['CONDUCTO DE PAGO', 'CONDUCTO DE COBRO', 'MEDIO DE COBRO'],
    critical: false,
  },
];

export const RECEIPT_TYPE_FIELD: FieldSpec = {
  canonicalField: 'receiptType',
  exactHeader: 'TIPO DE RECIBO',
  aliases: ['TIPO RECIBO', 'TIPO'],
  critical: false,
};
