// Strict, pure single-value normalizers for carrier portal exports.
// Values that fail validation return a discriminated Read error code and are never guessed silently.
import type {
  CanonicalChannel,
  CanonicalLine,
  CanonicalRenewalStatus,
  CurrencyCode,
  MoneyCentavos,
  Read,
} from './types.ts';

const SCIENTIFIC_NOTATION = /^[+-]?\d+(?:[.,]\d+)?[eE][+-]?\d+$/u;
const GNP_POLICY_DIGITS = /^\d{14}$/u;
const GNP_FOLIO_DIGITS = /^\d{12}$/u;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/u;
const DMY_HYPHEN = /^(\d{1,2})\s*-\s*(\d{1,2})\s*-\s*(\d{4})$/u;
const DMY_SLASH = /^(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{4})$/u;
const MONEY_NUMBER = /^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?$/u;
const MIN_VALID_YEAR = 1900;
const MAX_VALID_YEAR = 2200;
const MS_PER_DAY = 86_400_000;

/** Normalizes a column header or lookup label: NFD accent strip, uppercase, single spaces, trimmed. */
export function normalizeHeaderKey(raw: string): string {
  return raw.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/gu, ' ').trim().toUpperCase();
}

/** Normalizes a person or entity name: NFD accent strip, uppercase, collapsed whitespace. */
export function normalizeNameKey(raw: string): string {
  return normalizeHeaderKey(raw);
}

/** Order-independent sorted token key for cross-module name matching. */
export function nameTokenSetKey(raw: string): string {
  return normalizeNameKey(raw)
    .replace(/[^A-Z0-9 ]/gu, ' ')
    .split(' ')
    .filter((token) => token !== '')
    .sort()
    .join(' ');
}

/** Collapses internal whitespace, removes empty trailing/inline `()`, and trims carrier status labels. */
export function normalizeStatusText(raw: string): string {
  return raw
    .replace(/\(\s*\)/gu, '')
    .replace(/\s+/gu, ' ')
    .trim();
}

function isValidDateParts(year: number, month: number, day: number): boolean {
  if (year < MIN_VALID_YEAR || year > MAX_VALID_YEAR) return false;
  if (month < 1 || month > 12) return false;
  return day >= 1 && day <= 31;
}

function buildValidatedIsoDate(year: number, month: number, day: number): string | null {
  if (!isValidDateParts(year, month, day)) return null;
  const timestamp = Date.UTC(year, month - 1, day);
  if (!Number.isFinite(timestamp)) return null;
  const check = new Date(timestamp);
  const matches =
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day;
  if (!matches) return null;
  const yyyy = String(year).padStart(4, '0');
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Parses a calendar date in `DD - MM - YYYY`, `DD/MM/YYYY`, or `YYYY-MM-DD` format into strict ISO
 * `YYYY-MM-DD`. Rejects impossible calendar dates such as `2026-02-30`.
 */
export function parseCalendarDate(raw: string): Read<string, 'empty' | 'invalid_date'> {
  const trimmed = raw.trim();
  if (trimmed === '') return { ok: false, code: 'empty' };

  const isoMatch = ISO_DATE.exec(trimmed);
  if (isoMatch !== null) {
    const iso = buildValidatedIsoDate(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3]),
    );
    return iso !== null ? { ok: true, value: iso } : { ok: false, code: 'invalid_date' };
  }

  const dmyMatch = DMY_HYPHEN.exec(trimmed) ?? DMY_SLASH.exec(trimmed);
  if (dmyMatch !== null) {
    const iso = buildValidatedIsoDate(
      Number(dmyMatch[3]),
      Number(dmyMatch[2]),
      Number(dmyMatch[1]),
    );
    return iso !== null ? { ok: true, value: iso } : { ok: false, code: 'invalid_date' };
  }

  return { ok: false, code: 'invalid_date' };
}

/** Computes exact signed UTC calendar day difference (`endIso - startIso`). */
export function calendarDaysBetween(startIso: string, endIso: string): number {
  const start = Date.parse(`${startIso}T00:00:00Z`);
  const end = Date.parse(`${endIso}T00:00:00Z`);
  return Math.round((end - start) / MS_PER_DAY);
}

interface ExtractedMoneyParts {
  readonly isNegative: boolean;
  readonly numericText: string;
  readonly currency: CurrencyCode;
}

function extractMoneyParts(trimmed: string): ExtractedMoneyParts | null {
  let working = trimmed;
  let currency: CurrencyCode = 'MXN';

  const trailingCurrency = /\s+([A-Z]{3})$/iu.exec(working);
  if (trailingCurrency?.[1] !== undefined) {
    currency = trailingCurrency[1].toUpperCase();
    working = working.slice(0, trailingCurrency.index).trim();
  }

  let isNegative = false;
  if (working.startsWith('-')) {
    isNegative = true;
    working = working.slice(1).trim();
  } else if (working.startsWith('+')) {
    working = working.slice(1).trim();
  }

  if (working.startsWith('$')) {
    working = working.slice(1).trim();
  }

  if (!isNegative && working.startsWith('-')) {
    isNegative = true;
    working = working.slice(1).trim();
  }

  if (working === '') return null;
  return { isNegative, numericText: working, currency };
}

function parseExactCentavos(numericText: string): number | null {
  const match = MONEY_NUMBER.exec(numericText);
  if (match === null) return null;

  const clean = numericText.replace(/,/gu, '');
  const dotIndex = clean.indexOf('.');
  const wholePart = dotIndex === -1 ? clean : clean.slice(0, dotIndex);
  const rawFraction = dotIndex === -1 ? '' : clean.slice(dotIndex + 1);

  const trimmedExtraZeros = rawFraction.length > 2 ? rawFraction.replace(/0+$/u, '') : rawFraction;
  if (trimmedExtraZeros.length > 2) return null;

  const centsPart = trimmedExtraZeros.padEnd(2, '0');
  const whole = Number(wholePart);
  const cents = Number(centsPart);
  if (!Number.isSafeInteger(whole) || !Number.isSafeInteger(cents)) return null;

  const total = whole * 100 + cents;
  return Number.isSafeInteger(total) ? total : null;
}

/**
 * Parses currency strings such as `$1,234.56 MXN`, `-$450.25 MXN`, or bare `1234.56` into exact
 * integer centavos with zero floating-point arithmetic.
 */
export function parseMoneyCentavos(raw: string): Read<MoneyCentavos, 'empty' | 'invalid_money'> {
  const trimmed = raw.trim();
  if (trimmed === '') return { ok: false, code: 'empty' };

  const parts = extractMoneyParts(trimmed);
  if (parts === null) return { ok: false, code: 'invalid_money' };

  const absCentavos = parseExactCentavos(parts.numericText);
  if (absCentavos === null) return { ok: false, code: 'invalid_money' };

  const centavos = parts.isNegative && absCentavos !== 0 ? -absCentavos : absCentavos;
  return { ok: true, value: { centavos, currency: parts.currency } };
}

/** Returns true when a cell value looks like Excel scientific-notation corruption (e.g. `3.4821E+13`). */
export function isScientificNotation(raw: string): boolean {
  return SCIENTIFIC_NOTATION.test(raw.trim());
}

/**
 * Validates a GNP policy number: exact 14 digits preserving leading zeros.
 * Never redacts Luhn-valid policy numbers; explicitly flags scientific-notation corruption.
 */
export function parseGnpPolicyNumber(
  raw: string,
): Read<string, 'empty' | 'scientific_notation_corrupted' | 'invalid_policy_number'> {
  const trimmed = raw.trim();
  if (trimmed === '') return { ok: false, code: 'empty' };
  if (isScientificNotation(trimmed)) return { ok: false, code: 'scientific_notation_corrupted' };
  if (!GNP_POLICY_DIGITS.test(trimmed)) return { ok: false, code: 'invalid_policy_number' };
  return { ok: true, value: trimmed };
}

/**
 * Validates a GNP receipt folio: exact 12 digits preserving leading zeros.
 * Explicitly flags scientific-notation corruption.
 */
export function parseGnpFolio(
  raw: string,
): Read<string, 'empty' | 'scientific_notation_corrupted' | 'invalid_folio'> {
  const trimmed = raw.trim();
  if (trimmed === '') return { ok: false, code: 'empty' };
  if (isScientificNotation(trimmed)) return { ok: false, code: 'scientific_notation_corrupted' };
  if (!GNP_FOLIO_DIGITS.test(trimmed)) return { ok: false, code: 'invalid_folio' };
  return { ok: true, value: trimmed };
}

/**
 * Parses `Póliza renovada` in GNP Renovaciones: `''` or `'0'` means not yet renewed (`null`);
 * any other value must be a valid 14-digit GNP policy number.
 */
export function parseOptionalGnpRenewalPolicy(
  raw: string,
): Read<string | null, 'scientific_notation_corrupted' | 'invalid_policy_number'> {
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed === '0') return { ok: true, value: null };
  const parsed = parseGnpPolicyNumber(trimmed);
  if (parsed.ok) return { ok: true, value: parsed.value };
  return {
    ok: false,
    code:
      parsed.code === 'scientific_notation_corrupted'
        ? 'scientific_notation_corrupted'
        : 'invalid_policy_number',
  };
}

const LINE_ALIASES: Readonly<Record<string, CanonicalLine>> = {
  AUTOS: 'autos',
  AUTO: 'autos',
  AUTOMOVILES: 'autos',
  VIDA: 'vida',
  GMM: 'gastos_medicos',
  'GASTOS MEDICOS': 'gastos_medicos',
  'GASTOS MEDICOS MAYORES': 'gastos_medicos',
  HOGAR: 'hogar',
  'CASA HABITACION': 'hogar',
  DANOS: 'danos',
};

/** Maps a carrier line-of-business label to the canonical line union. */
export function normalizeLine(raw: string): CanonicalLine {
  const key = normalizeHeaderKey(raw);
  return LINE_ALIASES[key] ?? 'otro';
}

/** Maps a carrier payment-channel label to the canonical channel union. */
export function normalizeChannel(raw: string): CanonicalChannel {
  const key = normalizeHeaderKey(raw);
  if (
    key === 'BANCO' ||
    key === 'CARGO AUTOMATICO' ||
    key === 'DOMICILIACION' ||
    key === 'DOMICILIADO'
  ) {
    return 'bank_debit';
  }
  if (key === 'INTERMEDIARIO' || key === 'AGENTE') return 'agent_collection';
  return 'unknown';
}

/** Maps a GNP renewal status label to the canonical renewal status union. */
export function normalizeRenewalStatus(raw: string): CanonicalRenewalStatus {
  const key = normalizeHeaderKey(normalizeStatusText(raw));
  if (key === 'RENOVADA') return 'renovada';
  if (key === 'SIN RENOVACION AGIL') return 'sin_renovacion_agil';
  if (key === 'CANCELADA NO RENOVABLE') return 'cancelada_no_renovable';
  if (key === 'POR RENOVAR') return 'por_renovar';
  return 'otro';
}
