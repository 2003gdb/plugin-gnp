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

const RFC_BASE = /^[A-ZÑ&]{3,4}\d{6}$/u;

/** What GNP needs to quote that this person and their cars are missing, in plain words. */
export function missingToQuote(p: {
  person: Pick<PersonView, 'id' | 'rfc' | 'birth_date' | 'gender' | 'person_type' | 'postal_code'>;
  vehicles: Pick<VehicleView, 'contact_id' | 'insured' | 'vehicle_type' | 'vin'>[];
}): string[] {
  const missing: string[] = [];
  const person = p.person;
  if (person.rfc !== null && RFC_BASE.test(person.rfc)) missing.push('homoclave del RFC');
  if (person.rfc === null) missing.push('RFC');
  if (person.birth_date === null) missing.push('fecha de nacimiento');
  if (person.gender === null) missing.push('género');
  if (person.person_type === null) missing.push('tipo de persona');
  if (person.postal_code === null) missing.push('código postal');
  const own = p.vehicles.filter((v) => v.contact_id === person.id && v.insured);
  if (own.some((v) => v.vehicle_type === null)) missing.push('tipo de vehículo');
  if (own.some((v) => v.vin === null || v.vin.length < 17)) missing.push('serie completa (17)');
  return missing;
}
