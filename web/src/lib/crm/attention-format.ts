// Display helpers for the attention queue: labels, money, phone and short tags.
import { findCarrierByName } from '@/lib/carrier-import/registry';
import { normalizePhoneE164, toWhatsAppUrlDigits } from '@/lib/carrier-import/core/phone';
import type { QueueContactRow } from './attention-queue-types';
import { formatPolicyNumber } from './policy-number';

const LINE_LABELS: Readonly<Record<string, string>> = {
  autos: 'Autos',
  vida: 'Vida',
  gastos_medicos: 'Gastos médicos',
  hogar: 'Hogar',
  danos: 'Daños',
  otro: 'Seguro',
};

const mxnFormatter = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  maximumFractionDigits: 2,
});

export function formatCentavos(centavos: number | null, currency = 'MXN'): string | null {
  if (centavos === null) return null;
  const amount = centavos / 100;
  if (currency.toUpperCase() === 'MXN') return mxnFormatter.format(amount);
  return `${amount.toLocaleString('es-MX', { maximumFractionDigits: 2 })} ${currency.toUpperCase()}`;
}

/** Visible insurer name from the registry; the stored carrier id when it is not registered. */
export function carrierLabel(carrier: string): string {
  return findCarrierByName(carrier)?.label ?? carrier;
}

export function formatPolicySummary(input: {
  readonly insurer: string;
  readonly line: string | null;
  readonly policyNumber: string | null;
}): string {
  const line = input.line !== null ? (LINE_LABELS[input.line] ?? input.line) : null;
  const number = input.policyNumber === null ? null : formatPolicyNumber(input.policyNumber);
  return [input.insurer, line, number]
    .filter((part): part is string => part !== null && part !== '')
    .join(' · ');
}

export function resolveContactPhone(contact: QueueContactRow | undefined): {
  readonly phone: string | null;
  readonly waDigits: string | null;
} {
  const raw = contact?.phone ?? contact?.wa_id ?? null;
  if (raw === null || raw.trim() === '') return { phone: null, waDigits: null };
  const normalized = normalizePhoneE164(raw);
  if (!normalized.ok) return { phone: raw, waDigits: null };
  const digits = toWhatsAppUrlDigits(normalized.value);
  return { phone: normalized.value, waDigits: digits !== '' ? digits : null };
}

export function formatRenewalShortTag(days: number): string {
  if (days < 0) return `Vencida ${String(Math.abs(days))}d`;
  if (days === 0) return 'Renueva hoy';
  if (days === 1) return 'Renueva mañana';
  return `Renueva en ${String(days)}d`;
}

export function formatCollectionShortTag(days: number): string {
  if (days < 0) return `Vencido ${String(Math.abs(days))}d`;
  if (days === 0) return 'Vence hoy';
  if (days === 1) return 'Pago mañana';
  return `Pago en ${String(days)}d`;
}

export function isNonEmpty(value: string | null | undefined): boolean {
  return typeof value === 'string' && value !== '';
}
