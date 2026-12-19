// The client panel's view of one person: their group, cars, policies and recent edits.
import type { Database } from '@/types/database';
import type { DocumentKind } from './client-documents';
import type { PolicyClassification, PortfolioState } from './carrier-status';

type Tables = Database['public']['Tables'];
export type PersonView = Tables['contacts']['Row'];
export type VehicleView = Tables['vehicles']['Row'];
export interface PolicyCarrierState {
  readonly state: PortfolioState;
  readonly urgencyDays: number | null;
  readonly urgencyReason: string | null;
  /** Carrier-given cause for a cancelled policy (e.g. "Cancelada por falta de pago"). */
  readonly reasonDetail?: string | null | undefined;
}
/** The carrier-derived state the client panel shows for one classified policy. */
export function carrierStateOf(c: PolicyClassification): PolicyCarrierState {
  return {
    state: c.state,
    urgencyDays: c.daysUntil,
    urgencyReason: c.reason,
    reasonDetail: c.reasonDetail ?? null,
  };
}
/**
 * One carrier-reported receipt (paid, pending, rejected, cancelled) for a policy. `unconfirmed_payment`
 * is a pending receipt that left the carrier's report with no paid or cancelled trace.
 */
export interface PolicyCarrierReceipt {
  readonly externalFolio: string;
  readonly reportKind:
    'pending_receipts' | 'paid_receipts' | 'cancelled_receipts' | 'unconfirmed_payment';
  readonly carrierStatus: string | null;
  readonly amountCentavos: number | null;
  readonly currency: string;
  readonly periodStart: string | null;
  readonly periodEnd: string | null;
  readonly paidOn: string | null;
  readonly cancelledOn: string | null;
  readonly channel: 'bank_debit' | 'agent_collection' | 'unknown';
  /** Confirmed paid receipt that reappeared as pending in a later snapshot cutoff. */
  readonly pendingAfterPaid?: boolean | undefined;
}
export type PolicyView = Tables['policies']['Row'] & {
  people: { contact_id: string; role: string; name: string; gender?: string | null | undefined }[];
  /** Carrier-derived state shared with the Pólizas table (Rechazo, Cancelada, Por renovar, Bien, Sin datos). */
  carrier_state?: PolicyCarrierState | undefined;
  /** Carrier-reported receipt history (GNP CSV observations) for next-payment & payment history display. */
  carrier_receipts?: readonly PolicyCarrierReceipt[] | undefined;
};
/** A person of the group as Perfil → Familia shows and edits them. */
export type FamilyMember = Pick<
  PersonView,
  | 'id'
  | 'name'
  | 'updated_at'
  | 'relationship'
  | 'age'
  | 'birth_date'
  | 'gender'
  | 'person_type'
  | 'curp'
  | 'first_names'
  | 'phone'
  | 'drives'
  | 'other_insurance'
  | 'other_insurer'
  | 'direct_contact'
  | 'economic_dependent'
> & {
  /** Insurer of a current policy they are on, or null when they have none with César. */
  readonly policy: string | null;
};
export interface GroupView {
  /** The group's main person (null when this person is the main one or has no group). */
  readonly main: FamilyMember | null;
  /** Everyone else in the group. */
  readonly members: FamilyMember[];
}
export interface ChangeView {
  readonly entity: string;
  readonly entity_id: string;
  readonly field: string;
  readonly old_value: unknown;
  readonly new_value: unknown;
  readonly changed_by: string | null;
  readonly changed_at: string;
}
export interface ClientDocumentView {
  readonly id: string;
  readonly contact_id: string;
  readonly vehicle_id: string | null;
  readonly policy_id: string | null;
  readonly kind: DocumentKind;
  readonly file_name: string;
  readonly mime_type: string;
  readonly size_bytes: number;
  readonly created_at: string;
}
export interface Portfolio {
  readonly person: PersonView;
  readonly group: GroupView;
  readonly vehicles: VehicleView[];
  readonly policies: PolicyView[];
  readonly changes: ChangeView[];
  readonly documents?: readonly ClientDocumentView[];
}

/** The text, or the fallback when it is empty. */
export const orText = (text: string, fallback: string): string => (text === '' ? fallback : text);

const LINE_LABELS: Readonly<Record<string, string>> = {
  autos: 'Autos',
  vida: 'Vida',
  gastos_medicos: 'Gastos médicos',
  hogar: 'Hogar',
  danos: 'Daños',
  otro: 'Otro',
};

/** What a policy card shows as its insured subject: the car when present, or the line for non-auto policies. */
export function policySubjectLabel(
  policy: Pick<PolicyView, 'line'>,
  carName: string | undefined,
): string {
  const car = carName?.trim() ?? '';
  const line = policy.line === null ? undefined : (LINE_LABELS[policy.line] ?? policy.line);
  if (car !== '') return line !== undefined && policy.line !== 'autos' ? `${line} · ${car}` : car;
  if (policy.line === 'autos') return 'Autos · sin carro';
  return line ?? 'sin carro';
}

/** What a receipt of the Excel says, as stored by the import ({ number, value }). */
export function receiptText(r: unknown): string {
  return typeof r === 'object' && r !== null && 'value' in r && typeof r.value === 'string'
    ? r.value
    : '';
}

export type PolicyStatus = 'vigente' | 'vencida' | 'cancelada' | 'sin fecha';

export function policyStatus(
  p: Pick<PolicyView, 'cancelled' | 'end_on'>,
  today: string,
): PolicyStatus {
  if (p.cancelled) return 'cancelada';
  if (p.end_on === null) return 'sin fecha';
  return p.end_on >= today ? 'vigente' : 'vencida';
}

export function stageFromPolicies(
  policies: Pick<PolicyView, 'cancelled' | 'end_on' | 'cancel_ot' | 'cancel_date'>[],
  today: string,
): Tables['contacts']['Row']['client_type'] {
  const active = policies.some(
    (policy) =>
      policy.cancel_ot === null &&
      policy.cancel_date === null &&
      policyStatus(policy, today) === 'vigente',
  );
  if (active) return 'cliente';
  return policies.length === 0 ? 'prospecto' : 'antiguo_cliente';
}

/** What the clients table shows of a client's policies: the newest active one and how many more. */
export interface RowPolicy {
  readonly insurer: string;
  readonly end_on: string | null;
  readonly number: string | null;
  /** Forma de pago as the Excel writes it (ANUAL, MENSUAL…). */
  readonly payment: string | null;
  readonly more: number;
  readonly possibleCancellation: boolean;
}

function isRowPolicyCandidate(
  policy: Pick<PolicyView, 'cancelled' | 'end_on' | 'cancel_date'>,
  today: string,
): boolean {
  if (policy.cancel_date !== null) return false;
  const status = policyStatus(policy, today);
  return status === 'vigente' || status === 'sin fecha';
}

export function rowPolicy(
  policies: Pick<
    PolicyView,
    | 'insurer'
    | 'cancelled'
    | 'start_on'
    | 'end_on'
    | 'policy_number'
    | 'payment_frequency'
    | 'cancel_date'
    | 'cancel_ot'
  >[],
  today: string,
): RowPolicy | null {
  const current = policies
    .filter((p) => isRowPolicyCandidate(p, today))
    .sort((a, b) => {
      const aDated = a.end_on !== null ? 0 : 1;
      const bDated = b.end_on !== null ? 0 : 1;
      if (aDated !== bDated) return aDated - bDated;
      return (b.start_on ?? '').localeCompare(a.start_on ?? '');
    });
  const newest = current[0];
  if (newest === undefined) return null;
  return {
    insurer: newest.insurer,
    end_on: newest.end_on,
    number: newest.policy_number,
    payment: newest.payment_frequency,
    more: current.length - 1,
    possibleCancellation: newest.cancel_ot !== null,
  };
}

/** Insurer of the first current policy (not cancelled, not ended), or null. */
export function currentInsurer(
  policies: Pick<PolicyView, 'insurer' | 'cancelled' | 'end_on'>[],
  today: string,
): string | null {
  return policies.find((p) => policyStatus(p, today) === 'vigente')?.insurer ?? null;
}

/** The portfolio with one saved field: the new value and the row's new updated_at. */
type Rows = { id: string }[];
export function patchPortfolio<
  P extends {
    person: { id: string };
    group: { main: { id: string } | null; members: Rows };
    vehicles: Rows;
    policies: Rows;
  } = Portfolio,
>(
  p: P,
  change: {
    entity: 'contact' | 'vehicle' | 'policy';
    id: string;
    field: string;
    value: unknown;
    updatedAt: string;
  },
): P {
  const set = <T extends { id: string }>(row: T): T =>
    row.id === change.id
      ? { ...row, [change.field]: change.value, updated_at: change.updatedAt }
      : row;
  if (change.entity === 'contact')
    return {
      ...p,
      person: set(p.person),
      group: {
        main: p.group.main === null ? null : set(p.group.main),
        members: p.group.members.map(set),
      },
    };
  if (change.entity === 'vehicle') return { ...p, vehicles: p.vehicles.map(set) };
  return { ...p, policies: p.policies.map(set) };
}
