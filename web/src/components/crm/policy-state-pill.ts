// Shared carrier-derived policy state pill used by both the Pólizas table and the client drawer.
import {
  isGraceExpiredReasonLabel,
  isGraceReasonLabel,
  REJECTED_PAYMENT_TAG,
  URGENT_RENEWAL_DAYS,
  type PortfolioState,
} from '@/lib/crm/carrier-status';
import type { Tone } from './avatar';

export const REJECTED_PAYMENT_LABEL = REJECTED_PAYMENT_TAG;

export interface PolicyStateInput {
  readonly state: PortfolioState;
  readonly urgencyDays: number | null;
  readonly urgencyReason: string | null;
  readonly reasonDetail?: string | null | undefined;
}

/** The carrier says it is cancelled but the agent has not confirmed it yet (`reportedOnly`). */
export const REPORTED_CANCELLATION_LABEL = 'Cancelación reportada';

export function policyStatePill(
  input: PolicyStateInput,
  reportedOnly = false,
): {
  readonly tone: Tone;
  readonly label: string;
} {
  switch (input.state) {
    case 'por_renovar': {
      const reason = input.urgencyReason;
      if (isGraceReasonLabel(reason) || isGraceExpiredReasonLabel(reason)) {
        return { tone: 'red', label: reason ?? 'Vencido' };
      }
      const urgent =
        reason === 'Rechazo' ||
        reason?.startsWith(REJECTED_PAYMENT_LABEL) === true ||
        (input.urgencyDays !== null && input.urgencyDays <= URGENT_RENEWAL_DAYS);
      return { tone: urgent ? 'red' : 'amber', label: reason ?? 'Por renovar' };
    }
    case 'cancelada':
      return {
        tone: 'red',
        label: reportedOnly ? REPORTED_CANCELLATION_LABEL : 'Cancelada',
      };
    case 'bien':
      return { tone: 'green', label: 'Bien' };
    case 'sin_datos':
      return { tone: 'gray', label: 'Sin datos' };
  }
}

/** The carrier's cause, said once: skipped when the pill label already names it. */
function cancelledInfo(input: PolicyStateInput): string {
  const detail = input.reasonDetail ?? '';
  if (detail !== '' && detail !== policyStatePill(input).label) return `${detail}.`;
  return 'La aseguradora reportó una cancelación o una póliza no renovable.';
}

/** Hover explanation for a policy's carrier-derived Estado pill in the client drawer. */
export function policyStateInfo(input: PolicyStateInput): string {
  switch (input.state) {
    case 'por_renovar': {
      const detail = input.reasonDetail ?? '';
      if (detail !== '') return detail;
      const reason = input.urgencyReason ?? '';
      if (reason === 'Rechazo' || reason.startsWith(REJECTED_PAYMENT_LABEL)) {
        return 'La aseguradora reportó un cobro domiciliado rechazado.';
      }
      if (isGraceReasonLabel(reason)) {
        return 'Recibo vencido; la póliza sigue vigente si se paga antes de la fecha límite.';
      }
      if (isGraceExpiredReasonLabel(reason)) {
        return 'Ya venció el plazo límite sin pago; la póliza quedó sin cobertura.';
      }
      if (reason.startsWith('Cobranza')) return 'El agente debe dar seguimiento a este recibo.';
      return 'La etiqueta indica cuándo vence o cuánto lleva vencida la póliza.';
    }
    case 'cancelada':
      return cancelledInfo(input);
    case 'bien':
      return 'Póliza vigente y al corriente según el último reporte.';
    case 'sin_datos':
      return 'Sin reporte reciente de la aseguradora para esta póliza.';
  }
}
