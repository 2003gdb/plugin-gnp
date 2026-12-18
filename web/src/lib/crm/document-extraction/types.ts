// What the portal read from a photo or PDF. A value is only proposed: the agent sees it, can change it
// and confirms. Anything unread stays out (never invented); anything doubtful is marked to review.
import type { PERSON_FIELDS, POLICY_FIELDS, VEHICLE_FIELDS } from '../new-client';

/** `leido`: matched a fixed rule and its checks. `revisar`: found, but the agent should look at it. */
export type ReadStatus = 'leido' | 'revisar';

export interface ReadValue {
  readonly value: string;
  readonly status: ReadStatus;
}

export type ReadFields<K extends string> = Partial<Record<K, ReadValue>>;

/** Person columns the INE can fill (all but email). Elector key, CIC/OCR and section are never read out. */
export type PersonField = Exclude<(typeof PERSON_FIELDS)[number], 'email'>;

export type PolicyField = (typeof POLICY_FIELDS)[number];

export type VehicleField = (typeof VEHICLE_FIELDS)[number];

export interface PolicyRead {
  readonly policy: ReadFields<PolicyField>;
  readonly person?: ReadFields<'first_names' | 'last_name_1' | 'last_name_2' | 'rfc'>;
  readonly vehicle: ReadFields<VehicleField>;
}

export const read = (value: string, ok: boolean): ReadValue => ({
  value,
  status: ok ? 'leido' : 'revisar',
});
