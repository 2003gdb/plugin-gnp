// Row-level validation and mapping for the GNP Renovaciones Autos report.
import { buildRawRow, cellValue, type TableRow } from '../../../core/table.ts';
import {
  nameTokenSetKey,
  normalizeChannel,
  normalizeNameKey,
  normalizeStatusText,
  parseCalendarDate,
  parseMoneyCentavos,
} from '../../../core/values.ts';
import type { CanonicalRenewalObservation, CurrencyCode, RowError } from '../../../types.ts';
import { parseGnpPolicyNumber, parseOptionalGnpRenewalPolicy } from '../ids.ts';
import { normalizeRenewalStatus } from '../status.ts';

function trimmedOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed !== '' ? trimmed : null;
}

interface OptionalPremiumInput {
  readonly raw: string;
  readonly rowNumber: number;
  readonly column: string;
  readonly errors: RowError[];
}

function parseOptionalPremium(input: OptionalPremiumInput): {
  readonly centavos: number | null;
  readonly currency: CurrencyCode | null;
} {
  const trimmed = input.raw.trim();
  if (trimmed === '') return { centavos: null, currency: null };
  const parsed = parseMoneyCentavos(trimmed);
  if (!parsed.ok) {
    input.errors.push({ row: input.rowNumber, column: input.column, code: parsed.code });
    return { centavos: null, currency: null };
  }
  return { centavos: parsed.value.centavos, currency: parsed.value.currency };
}

export interface RenewalRowOutcome {
  readonly observation: CanonicalRenewalObservation | null;
  readonly errors: readonly RowError[];
  readonly hasScientificNotation: boolean;
}

interface ValidatedRenewalCore {
  readonly policyholderName: string;
  readonly policyNumber: string;
  readonly renewedPolicyNumber: string | null;
  readonly coverageStartDate: string;
  readonly coverageEndDate: string;
  readonly rawCarrierStatus: string;
  readonly previousPremiumCentavos: number | null;
  readonly newPremiumCentavos: number | null;
  readonly currency: CurrencyCode;
}

function validateRenewalPolicies(
  row: TableRow,
  indices: ReadonlyMap<string, number>,
  errors: RowError[],
): {
  readonly policyNumber: string | null;
  readonly renewedPolicyNumber: string | null;
  readonly renewedValid: boolean;
  readonly hasScientificNotation: boolean;
} {
  let hasScientificNotation = false;
  const policy = parseGnpPolicyNumber(cellValue(row, indices, 'policyNumber'));
  if (!policy.ok) {
    errors.push({ row: row.rowNumber, column: 'policyNumber', code: policy.code });
    if (policy.code === 'scientific_notation_corrupted') hasScientificNotation = true;
  }
  const renewed = parseOptionalGnpRenewalPolicy(cellValue(row, indices, 'renewedPolicyNumber'));
  if (!renewed.ok) {
    errors.push({ row: row.rowNumber, column: 'renewedPolicyNumber', code: renewed.code });
    if (renewed.code === 'scientific_notation_corrupted') hasScientificNotation = true;
  }
  return {
    policyNumber: policy.ok ? policy.value : null,
    renewedPolicyNumber: renewed.ok ? renewed.value : null,
    renewedValid: renewed.ok,
    hasScientificNotation,
  };
}

function validateRenewalDates(
  row: TableRow,
  indices: ReadonlyMap<string, number>,
  errors: RowError[],
): { readonly startDate: string | null; readonly endDate: string | null } {
  const start = parseCalendarDate(cellValue(row, indices, 'coverageStartDate'));
  if (!start.ok) {
    errors.push({ row: row.rowNumber, column: 'coverageStartDate', code: start.code });
  }
  const end = parseCalendarDate(cellValue(row, indices, 'coverageEndDate'));
  if (!end.ok) {
    errors.push({ row: row.rowNumber, column: 'coverageEndDate', code: end.code });
  }
  return {
    startDate: start.ok ? start.value : null,
    endDate: end.ok ? end.value : null,
  };
}

function validateRenewalCore(
  row: TableRow,
  indices: ReadonlyMap<string, number>,
): {
  readonly core: ValidatedRenewalCore | null;
  readonly errors: readonly RowError[];
  readonly hasScientificNotation: boolean;
} {
  const errors: RowError[] = [];
  const policyholderName = cellValue(row, indices, 'policyholderName').trim();
  if (policyholderName === '') {
    errors.push({ row: row.rowNumber, column: 'policyholderName', code: 'empty' });
  }
  const policies = validateRenewalPolicies(row, indices, errors);
  const dates = validateRenewalDates(row, indices, errors);
  const rawCarrierStatus = normalizeStatusText(cellValue(row, indices, 'rawStatus'));
  if (rawCarrierStatus === '') {
    errors.push({ row: row.rowNumber, column: 'rawStatus', code: 'empty' });
  }
  const prevPremium = parseOptionalPremium({
    raw: cellValue(row, indices, 'previousPremium'),
    rowNumber: row.rowNumber,
    column: 'previousPremium',
    errors,
  });
  const newPremium = parseOptionalPremium({
    raw: cellValue(row, indices, 'newPremium'),
    rowNumber: row.rowNumber,
    column: 'newPremium',
    errors,
  });

  if (
    errors.length > 0 ||
    policies.policyNumber === null ||
    dates.startDate === null ||
    dates.endDate === null
  ) {
    return { core: null, errors, hasScientificNotation: policies.hasScientificNotation };
  }

  return {
    core: {
      policyholderName,
      policyNumber: policies.policyNumber,
      renewedPolicyNumber: policies.renewedPolicyNumber,
      coverageStartDate: dates.startDate,
      coverageEndDate: dates.endDate,
      rawCarrierStatus,
      previousPremiumCentavos: prevPremium.centavos,
      newPremiumCentavos: newPremium.centavos,
      currency: newPremium.currency ?? prevPremium.currency ?? 'MXN',
    },
    errors: [],
    hasScientificNotation: false,
  };
}

export function parseRenewalRow(
  row: TableRow,
  headers: readonly string[],
  indices: ReadonlyMap<string, number>,
): RenewalRowOutcome {
  const validated = validateRenewalCore(row, indices);
  if (validated.core === null) {
    return {
      observation: null,
      errors: validated.errors,
      hasScientificNotation: validated.hasScientificNotation,
    };
  }
  const { core } = validated;
  const rawChannel = cellValue(row, indices, 'channel').trim();

  return {
    observation: {
      carrier: 'gnp',
      reportKind: 'renewals',
      lineOfBusiness: 'autos',
      policyholderName: core.policyholderName,
      policyholderNameKey: normalizeNameKey(core.policyholderName),
      policyholderNameTokens: nameTokenSetKey(core.policyholderName),
      vehicleDescription: trimmedOrNull(cellValue(row, indices, 'vehicleDescription')),
      lowMileageBadge: trimmedOrNull(cellValue(row, indices, 'lowMileageBadge')),
      coverageStartDate: core.coverageStartDate,
      coverageEndDate: core.coverageEndDate,
      status: normalizeRenewalStatus(core.rawCarrierStatus),
      rawCarrierStatus: core.rawCarrierStatus,
      rejectionReason: trimmedOrNull(cellValue(row, indices, 'rejectionReason')),
      policyNumber: core.policyNumber,
      policyVersion: trimmedOrNull(cellValue(row, indices, 'policyVersion')),
      paymentFrequency: trimmedOrNull(cellValue(row, indices, 'paymentFrequency')),
      channel: normalizeChannel(rawChannel),
      rawChannel,
      previousPremiumCentavos: core.previousPremiumCentavos,
      newPremiumCentavos: core.newPremiumCentavos,
      currency: core.currency,
      renewedPolicyNumber: core.renewedPolicyNumber,
      isAdditionalContribution: false,
      sourceRowNumber: row.rowNumber,
      rawRow: buildRawRow(headers, row.values),
      extra: {},
    },
    errors: [],
    hasScientificNotation: false,
  };
}

