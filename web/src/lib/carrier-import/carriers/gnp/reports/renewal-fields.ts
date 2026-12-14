// Column layout of the GNP Renovaciones Autos workbook (`Lista_previos_renovacion.xlsx`).
import { looksLikeDate, looksLikeMoney } from '../../../core/values.ts';
import type { FieldSpec } from '../../../spec.ts';
import { looksLikeGnpPolicy } from '../ids.ts';

export const RENEWAL_FIELDS: readonly FieldSpec[] = [
    {
      canonicalField: 'policyholderName',
      exactHeader: 'CONTRATANTE',
      aliases: ['NOMBRE CONTRATANTE', 'CLIENTE', 'ASEGURADO'],
      critical: true,
    },
    {
      canonicalField: 'vehicleDescription',
      exactHeader: 'DESCRIPCION',
      aliases: ['VEHICULO', 'DESCRIPCION VEHICULO', 'BIEN ASEGURADO'],
      critical: false,
    },
    {
      canonicalField: 'lowMileageBadge',
      exactHeader: 'DISTINTIVO BAJO KILOMETRAJE',
      aliases: ['BAJO KILOMETRAJE'],
      critical: false,
    },
    {
      canonicalField: 'coverageEndDate',
      exactHeader: 'FIN DE VIGENCIA',
      aliases: ['FIN VIGENCIA', 'VIGENCIA FIN'],
      critical: true,
      matches: looksLikeDate,
    },
    {
      canonicalField: 'rawStatus',
      exactHeader: 'ESTATUS',
      aliases: ['ESTADO', 'ESTATUS RENOVACION'],
      critical: true,
    },
    {
      canonicalField: 'rejectionReason',
      exactHeader: 'MOTIVO RECHAZO',
      aliases: ['MOTIVO DE RECHAZO', 'RAZON RECHAZO'],
      critical: false,
    },
    {
      canonicalField: 'coverageStartDate',
      exactHeader: 'INICIO DE VIGENCIA',
      aliases: ['INICIO VIGENCIA', 'VIGENCIA INICIO'],
      critical: true,
      matches: looksLikeDate,
    },
    {
      canonicalField: 'policyNumber',
      exactHeader: 'NO. POLIZA',
      aliases: ['NO POLIZA', 'NO. DE POLIZA', 'NUMERO DE POLIZA', 'POLIZA'],
      critical: true,
      matches: looksLikeGnpPolicy,
    },
    {
      canonicalField: 'policyVersion',
      exactHeader: 'VERSION POLIZA',
      aliases: ['VERSION DE POLIZA', 'VERSION'],
      critical: false,
    },
    {
      canonicalField: 'paymentFrequency',
      exactHeader: 'FORMA DE PAGO',
      aliases: ['PERIODICIDAD', 'FRECUENCIA DE PAGO'],
      critical: false,
    },
    {
      canonicalField: 'channel',
      exactHeader: 'CONDUCTO DE PAGO',
      aliases: ['CONDUCTO', 'CONDUCTO DE COBRO'],
      critical: false,
    },
    {
      canonicalField: 'previousPremium',
      exactHeader: 'PRIMA ANTERIOR',
      aliases: ['PRIMA PREVIA'],
      critical: false,
      matches: looksLikeMoney,
    },
    {
      canonicalField: 'newPremium',
      exactHeader: 'PRIMA NUEVA',
      aliases: ['PRIMA RENOVACION', 'PRIMA TOTAL'],
      critical: false,
      matches: looksLikeMoney,
    },
    {
      canonicalField: 'renewedPolicyNumber',
      exactHeader: 'POLIZA RENOVADA',
      aliases: ['NO. POLIZA RENOVADA', 'NUEVA POLIZA'],
      critical: false,
      matches: looksLikeGnpPolicy,
    },
];
