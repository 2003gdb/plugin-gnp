// High-confidence (>=95%) deterministic deductions for messy agent Excel imports.
// Anything ambiguous or unrecoverable returns null so broken data never enters the CRM.
import { normKey } from './sheet.ts';

const round2 = (n: number): number => Math.round(n * 100) / 100;

// ---------------------------------------------------------------------------
// ISO 3779 VIN validation & single/double-typo recovery
// ---------------------------------------------------------------------------
const VIN_WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2] as const;
const VIN_VALUES: Readonly<Record<string, number>> = {
  '0': 0,
  '1': 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  A: 1,
  B: 2,
  C: 3,
  D: 4,
  E: 5,
  F: 6,
  G: 7,
  H: 8,
  J: 1,
  K: 2,
  L: 3,
  M: 4,
  N: 5,
  P: 7,
  R: 9,
  S: 2,
  T: 3,
  U: 4,
  V: 5,
  W: 6,
  X: 7,
  Y: 8,
  Z: 9,
};

export function isValidIsoVin(raw: string): boolean {
  const vin = raw.toUpperCase().replace(/\s+/gu, '');
  if (!/^[A-HJ-NPR-Z0-9]{17}$/u.test(vin)) return false;
  let sum = 0;
  for (let i = 0; i < 17; i += 1) {
    const val = VIN_VALUES[vin.charAt(i)];
    const w = VIN_WEIGHTS[i];
    if (val === undefined || w === undefined) return false;
    sum += val * w;
  }
  const rem = sum % 11;
  const expected = rem === 10 ? 'X' : String(rem);
  return vin.charAt(8) === expected;
}

export function hammingDistance(a: string, b: string): number {
  if (a.length !== b.length) return Number.POSITIVE_INFINITY;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    if (a.charAt(i) !== b.charAt(i)) diff += 1;
  }
  return diff;
}

/** If the main VIN fails ISO 3779, recover a verified VIN within Hamming <= 2 from note columns. */
export function deduceCorrectedVin(
  rawVin: string | null,
  candidates: readonly string[],
): { vin: string | null; recoveredFrom: string | null } {
  const clean = (rawVin ?? '').toUpperCase().replace(/\s+/gu, '');
  if (clean === '') return { vin: null, recoveredFrom: null };
  if (isValidIsoVin(clean)) return { vin: clean, recoveredFrom: null };
  for (const raw of candidates) {
    const tokens = raw.toUpperCase().match(/[A-Z0-9]{17}/gu) ?? [];
    for (const candidate of tokens) {
      if (isValidIsoVin(candidate) && hammingDistance(clean, candidate) <= 2) {
        return { vin: candidate, recoveredFrom: raw };
      }
    }
  }
  return { vin: clean, recoveredFrom: null };
}

// ---------------------------------------------------------------------------
// Dates: tolerant MX parsing, inverted end_on recovery, embedded cancel dates
// ---------------------------------------------------------------------------
function validIsoDate(year: number, month: number, day: number): string | null {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const t = Date.parse(`${iso}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === iso ? iso : null;
}

function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function addOneYearIso(iso: string): string {
  const year = Number(iso.slice(0, 4)) + 1;
  const mm = Number(iso.slice(5, 7));
  const dd = Number(iso.slice(8, 10));
  return validIsoDate(year, mm, dd) ?? `${String(year)}-02-28`;
}

/** Parses ISO, D/M/YYYY, D-M-YYYY, missing-slash DDMM/YYYY, and anchored end-date typos. */
export function parseTolerantDate(raw: string, anchorStartOn?: string | null): string | null {
  const typed = raw.trim();
  if (typed === '') return null;

  const iso = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(typed);
  if (iso !== null) {
    return validIsoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  }

  // Standard MX D/M/YYYY or D-M-YYYY
  const mx = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/u.exec(typed);
  if (mx !== null) {
    const dd = Number(mx[1]);
    const mm = Number(mx[2]);
    const yyyy = Number(mx[3]);
    const exact = validIsoDate(yyyy, mm, dd);
    if (exact !== null) return exact;
    // Impossible calendar date in end_on (e.g. 31/02/2027 with start 2026-03-31 -> 2027-03-31)
    if (anchorStartOn != null && /^\d{4}-\d{2}-\d{2}$/u.test(anchorStartOn)) {
      const sYear = Number(anchorStartOn.slice(0, 4));
      const sMonth = Number(anchorStartOn.slice(5, 7));
      const sDay = Number(anchorStartOn.slice(8, 10));
      if (dd === sDay && yyyy === sYear + 1 && Math.abs(mm - sMonth) === 1) {
        return addOneYearIso(anchorStartOn);
      }
    }
    return null;
  }

  // Missing slash: DDMM/YYYY or DD/MMYYYY (e.g. "0904/2026" -> 2026-04-09)
  const noSlash1 = /^(\d{2})(\d{2})[/-](\d{4})$/u.exec(typed);
  const noSlash2 = /^(\d{2})[/-](\d{2})(\d{4})$/u.exec(typed);
  const noSlash = noSlash1 ?? noSlash2;
  if (noSlash !== null) {
    const yyyy = Number(noSlash[3]);
    if (yyyy >= 2015 && yyyy <= 2035) {
      return validIsoDate(yyyy, Number(noSlash[2]), Number(noSlash[1]));
    }
  }

  // 5-digit year typo anchored to start_on + 1 year (e.g. "18/08/20267" with start 2026-08-18)
  const fiveYear = /^(\d{1,2})[/-](\d{1,2})[/-](\d{5})$/u.exec(typed);
  if (fiveYear !== null && anchorStartOn != null && /^\d{4}-\d{2}-\d{2}$/u.test(anchorStartOn)) {
    const dd = Number(fiveYear[1]);
    const mm = Number(fiveYear[2]);
    const rawYear = fiveYear[3] ?? '';
    const targetYear = String(Number(anchorStartOn.slice(0, 4)) + 1);
    const sMonth = Number(anchorStartOn.slice(5, 7));
    const sDay = Number(anchorStartOn.slice(8, 10));
    if (dd === sDay && mm === sMonth) {
      for (let i = 0; i < 5; i += 1) {
        if (rawYear.slice(0, i) + rawYear.slice(i + 1) === targetYear) {
          return validIsoDate(Number(targetYear), mm, dd);
        }
      }
    }
  }

  return null;
}

/** Fixes inverted annual end dates (same MM-DD or start-1d with year <= start year). */
export function deduceEndOn(
  startOn: string | null,
  endOn: string | null,
  opts: { readonly line: string | null; readonly paymentFrequency: string | null },
): string | null {
  if (endOn === null) return null;
  if (startOn === null || endOn > startOn) return endOn;
  if (opts.line === 'vida' || opts.paymentFrequency === 'BIANUAL') return null;

  const startMmDd = startOn.slice(5);
  const endMmDd = endOn.slice(5);
  const prevDayMmDd = addDaysIso(startOn, -1).slice(5);
  if (endMmDd === startMmDd || endMmDd === prevDayMmDd) {
    const nextYear = Number(startOn.slice(0, 4)) + 1;
    const mm = Number(endMmDd.slice(0, 2));
    const dd = Number(endMmDd.slice(3, 5));
    return validIsoDate(nextYear, mm, dd) ?? `${String(nextYear)}-02-28`;
  }
  return null;
}

/** Extracts a single plausible DD/MM/YYYY date embedded in cancellation text. */
export function extractEmbeddedDate(
  text: string,
  startOn: string | null,
  endOn: string | null,
): string | null {
  const matches = [...text.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/gu)];
  if (matches.length !== 1) return null;
  const m = matches[0];
  if (m === undefined) return null;
  const iso = validIsoDate(Number(m[3]), Number(m[2]), Number(m[1]));
  if (iso === null) return null;
  if (startOn !== null && iso < addDaysIso(startOn, -60)) return null;
  if (endOn !== null && iso > addDaysIso(endOn, 60)) return null;
  return iso;
}

// ---------------------------------------------------------------------------
// Payment frequency canonicalization & multi-signal voting
// ---------------------------------------------------------------------------
const PAYMENT_SYNONYMS: Readonly<Record<string, string>> = {
  CONTADO: 'ANUAL',
  'PAGO UNICO': 'ANUAL',
  '1 PAGO': 'ANUAL',
  ANUAL: 'ANUAL',
  SEMESTRAL: 'SEMESTRAL',
  '2 PAGOS': 'SEMESTRAL',
  TRIMESTRAL: 'TRIMESTRAL',
  '4 PAGOS': 'TRIMESTRAL',
  MENSUAL: 'MENSUAL',
  '12 PAGOS': 'MENSUAL',
  BIANUAL: 'BIANUAL',
  BIENAL: 'BIANUAL',
};

export function canonicalPaymentFrequency(raw: string): string | null {
  const key = normKey(raw);
  if (key === '') return null;
  return PAYMENT_SYNONYMS[key] ?? key;
}

export function deducePaymentFrequency(
  rawValues: readonly string[],
  signals: {
    readonly paymentsCount: number | null;
    readonly netPremium: number | null;
    readonly surcharge: number | null;
    readonly totalPremium: number | null;
    readonly tax: number | null;
    readonly fee: number | null;
    readonly notesText: string;
  },
): string | null {
  const candidates = [
    ...new Set(rawValues.map(canonicalPaymentFrequency).filter((v): v is string => v !== null)),
  ];
  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0] ?? null;

  const scores = new Map<string, number>(candidates.map((c) => [c, 0]));
  const vote = (freq: string, weight: number): void => {
    if (scores.has(freq)) scores.set(freq, (scores.get(freq) ?? 0) + weight);
  };

  // Signal 1 (weight 3): NO. PAGOS
  if (signals.paymentsCount === 1) vote('ANUAL', 3);
  else if (signals.paymentsCount === 12) vote('MENSUAL', 3);
  else if (signals.paymentsCount === 4) vote('TRIMESTRAL', 3);
  else if (signals.paymentsCount === 2) {
    if (scores.has('BIANUAL')) vote('BIANUAL', 3);
    else vote('SEMESTRAL', 3);
  }

  // Signal 2 (weight 2): effective surcharge rate (explicit or IVA-16% implied when surcharge is 0)
  if (signals.netPremium !== null && signals.netPremium > 0) {
    let effSurcharge = signals.surcharge;
    if (
      (effSurcharge === null || effSurcharge === 0) &&
      signals.totalPremium !== null &&
      signals.tax !== null &&
      signals.fee !== null &&
      Math.abs(signals.tax - (signals.totalPremium / 1.16) * 0.16) <= 0.15
    ) {
      const implied = round2(signals.totalPremium - signals.tax - signals.netPremium - signals.fee);
      if (Math.abs(implied) > 1) effSurcharge = implied;
    }
    if (effSurcharge !== null) {
      const rate = effSurcharge / signals.netPremium;
      if (rate <= 0.001) vote('ANUAL', 2);
      else if (rate >= 0.06 && rate <= 0.105) vote('MENSUAL', 2);
      else if (rate >= 0.02 && rate <= 0.045) vote('SEMESTRAL', 2);
    }
  }

  // Signal 3 (weight 2): explicit BIANUAL note
  if (/\b(BIANUAL|BIENAL)\b/u.test(normKey(signals.notesText))) {
    vote('BIANUAL', 2);
  }

  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  const [first, second] = ranked;
  if (first !== undefined && first[1] >= 3 && first[1] - (second?.[1] ?? 0) >= 2) {
    return first[0];
  }
  return null;
}

// ---------------------------------------------------------------------------
// IVA 16% premium reconciliation & broken commission formula recovery
// ---------------------------------------------------------------------------
const STANDARD_SURCHARGE_RATES = [
  0.024, 0.03, 0.04, 0.048, 0.05, 0.06, 0.063, 0.064, 0.07, 0.08, 0.09,
] as const;
const STANDARD_ANNUAL_DISCOUNTS = [-0.02, -0.03, -0.05] as const;

function matchesStandardRate(rate: number, annual: boolean): boolean {
  const table: readonly number[] = annual ? STANDARD_ANNUAL_DISCOUNTS : STANDARD_SURCHARGE_RATES;
  return table.some((target) => Math.abs(rate - target) <= 0.0015);
}

export interface PremiumInput {
  readonly line: string | null;
  readonly paymentFrequency: string | null;
  readonly net: number | null;
  readonly fee: number | null;
  readonly surcharge: number | null;
  readonly tax: number | null;
  readonly total: number | null;
  readonly commission: number | null;
  readonly commissionFormula: string | null;
  readonly netCol: string | null;
}

export interface ReconciledPremiums {
  readonly net: number | null;
  readonly fee: number | null;
  readonly surcharge: number | null;
  readonly tax: number | null;
  readonly total: number | null;
  readonly commission: number | null;
}

function formulaRateOf(formula: string | null): { col: string; rate: number } | null {
  if (formula === null) return null;
  const m = /^=\$?([A-Z]+)\$?\d+\*(0?\.\d+|\d+(?:\.\d+)?)$/u.exec(formula.replace(/\s+/gu, ''));
  if (m === null) return null;
  const rate = Number(m[2]);
  if (!Number.isFinite(rate) || rate <= 0 || rate > 0.35) return null;
  return { col: m[1] ?? '', rate };
}

export function reconcilePremiums(input: PremiumInput): ReconciledPremiums {
  let { net, fee, surcharge, commission } = input;
  const { tax, total } = input;
  const oldNet = net;

  // Step 1: IVA 16% anchor (applies to taxed lines; vida is IVA-exempt in Mexico)
  if (
    input.line !== 'vida' &&
    total !== null &&
    total > 0 &&
    tax !== null &&
    tax > 0 &&
    Math.abs(tax - (total / 1.16) * 0.16) <= 0.15
  ) {
    const sub = round2(total - tax);
    const n = net ?? 0;
    const g = fee ?? 0;
    const r = surcharge ?? 0;
    const alreadyBalanced =
      net !== null && fee !== null && surcharge !== null && Math.abs(n + g + r - sub) <= 0.15;

    if (!alreadyBalanced) {
      let resolved = false;
      // Rule A: sign flip on surcharge (e.g. +2% instead of -2% discount, or -6.4% instead of +6.4%)
      if (
        net !== null &&
        fee !== null &&
        surcharge !== null &&
        r !== 0 &&
        Math.abs(n + g - r - sub) <= 0.15
      ) {
        surcharge = round2(-r);
        resolved = true;
      }
      // Rule B: net_premium missing/zero or copied from total_premium
      if (!resolved && fee !== null && (net === null || net === 0 || Math.abs(n - total) <= 0.05)) {
        const solvedNet = round2(sub - g - r);
        if (solvedNet > 0 && (r === 0 || (r / solvedNet >= -0.055 && r / solvedNet <= 0.12))) {
          net = solvedNet;
          resolved = true;
        }
      }
      // Rule C: surcharge missing (0) or copied from policy_fee
      if (
        !resolved &&
        net !== null &&
        net > 0 &&
        fee !== null &&
        (surcharge === null || r === 0 || Math.abs(r - g) <= 0.05)
      ) {
        const solvedSurcharge = round2(sub - n - g);
        const annual = input.paymentFrequency === 'ANUAL';
        if (
          matchesStandardRate(solvedSurcharge / n, annual) ||
          matchesStandardRate(solvedSurcharge / n, !annual)
        ) {
          surcharge = solvedSurcharge;
          resolved = true;
        }
      }
      // Rule D: policy_fee drifted (e.g. template $680 vs actual $650)
      if (!resolved && net !== null && net > 0 && fee !== null && surcharge !== null) {
        const solvedFee = round2(sub - n - r);
        if (
          solvedFee >= 400 &&
          solvedFee <= 1000 &&
          Math.abs(solvedFee % 10) < 0.01 &&
          Math.abs(solvedFee - g) <= 50
        ) {
          fee = solvedFee;
        }
      }
    }
  }

  // Step 2: Commission cascade & corrupted date-serial formula recovery
  const parsedFormula = formulaRateOf(input.commissionFormula);
  if (net !== null && net > 0) {
    // Cascade when net_premium was repaired (e.g. was 0 or equal to total)
    if (
      oldNet !== net &&
      (commission === null ||
        (oldNet !== null && oldNet > 0 && Math.abs(commission - round2(oldNet * 0.1)) <= 0.05))
    ) {
      const rate = parsedFormula?.rate ?? 0.1;
      commission = round2(net * rate);
    }
    // Corrupted formula pointing to a non-net column (e.g. =AH59*0.1 multiplying a date serial)
    else if (
      parsedFormula !== null &&
      input.netCol !== null &&
      parsedFormula.col !== input.netCol &&
      (commission === null || commission > net * 0.5)
    ) {
      commission = round2(net * parsedFormula.rate);
    }
  }
  // Never keep an absurd commission (> 50% of net or > total) without a clear source
  if (
    commission !== null &&
    ((net !== null && net > 0 && commission > net * 0.5) ||
      (total !== null && total > 0 && commission > total))
  ) {
    commission = null;
  }

  return { net, fee, surcharge, tax, total, commission };
}
