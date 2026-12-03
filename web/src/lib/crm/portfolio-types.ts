// The client panel's view of one person: their group, cars, policies and recent edits.
import type { Database } from '@/types/database';

type Tables = Database['public']['Tables'];
export type PersonView = Tables['contacts']['Row'];
export type VehicleView = Tables['vehicles']['Row'];
export type PolicyView = Tables['policies']['Row'] & {
  people: { contact_id: string; role: string; name: string }[];
};
export interface GroupView {
  /** The group's main person (null when this person is the main one or has no group). */
  readonly main: { id: string; name: string } | null;
  /** Everyone else in the group. */
  readonly members: { id: string; name: string }[];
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
export interface Portfolio {
  readonly person: PersonView;
  readonly group: GroupView;
  readonly vehicles: VehicleView[];
  readonly policies: PolicyView[];
  readonly changes: ChangeView[];
}

/** The text, or the fallback when it is empty. */
export const orText = (text: string, fallback: string): string => (text === '' ? fallback : text);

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

/** The portfolio with one saved field: the new value and the row's new updated_at. */
type Rows = { id: string }[];
export function patchPortfolio<
  P extends { person: { id: string }; vehicles: Rows; policies: Rows } = Portfolio,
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
  if (change.entity === 'contact') return { ...p, person: set(p.person) };
  if (change.entity === 'vehicle') return { ...p, vehicles: p.vehicles.map(set) };
  return { ...p, policies: p.policies.map(set) };
}
