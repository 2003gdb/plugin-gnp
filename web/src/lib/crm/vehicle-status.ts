// Pure vehicle insurance status derivation and duplicate-vehicle detection within a client's portfolio.
// Status is derived truthfully from linked policies (never stale from the manual default `insured = true`).
import type { PolicyView, VehicleView } from './portfolio-types';
import { vehicleLabel } from '@/components/crm/portfolio/vehicle-label';

export type VehicleStatusKind = 'asegurado' | 'no_asegurado';

export interface VehicleStatus {
  readonly kind: VehicleStatusKind;
  readonly label: 'Asegurado' | 'No asegurado';
  readonly tone: 'green' | 'red' | 'gray';
  readonly activePolicyCount: number;
  readonly totalPolicyCount: number;
}

export interface VehicleDuplicateFieldDiff {
  readonly field: MergeableVehicleField;
  readonly label: string;
  readonly values: readonly { readonly vehicleId: string; readonly value: string }[];
}

export interface DuplicateVehicleGroup {
  readonly key: string;
  readonly summary: string;
  readonly reason: 'same_plates' | 'similar_vin';
  readonly vehicles: readonly VehicleView[];
  readonly recommendedKeepId: string;
  readonly diffs: readonly VehicleDuplicateFieldDiff[];
}

export const MERGEABLE_VEHICLE_FIELDS = [
  ['vin', 'Número de serie'],
  ['plates', 'Placas'],
  ['engine_number', 'Número de motor'],
  ['brand', 'Marca'],
  ['sub_brand', 'Submarca'],
  ['version', 'Versión'],
  ['description', 'Descripción'],
  ['model_year', 'Modelo (año)'],
  ['vehicle_type', 'Tipo de vehículo'],
  ['origin', 'Procedencia'],
  ['use', 'Uso'],
  ['circulation_state', 'Estado donde circula'],
  ['verification_due_on', 'Próxima verificación'],
  ['gnp_catalog_key', 'Clave GNP'],
] as const;

export type MergeableVehicleField = (typeof MERGEABLE_VEHICLE_FIELDS)[number][0];

const PLACEHOLDER_PLATES = new Set([
  'ENTRAMITE',
  'TRAMITE',
  'SINPLACA',
  'SINPLACAS',
  'SP',
  'SN',
  'NA',
  'PERMISO',
  'PENDIENTE',
  'NINGUNA',
  'NINGUNO',
  'NUEVO',
  'NUEVA',
]);

function normalizeCode(raw: string | null | undefined): string {
  return (raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

/** Returns normalized plate only when it represents a real license plate (not a placeholder like EN TRAMITE). */
export function realPlateKey(raw: string | null | undefined): string | null {
  const norm = normalizeCode(raw);
  if (norm.length < 4 || PLACEHOLDER_PLATES.has(norm)) return null;
  return norm;
}

export interface TextDiffSegment {
  readonly text: string;
  readonly diff: boolean;
}

/** Splits `value` into matching and differing segments relative to `compareTo` so 1-2 char VIN typos stand out. */
export function diffTextSegments(value: string, compareTo: string): TextDiffSegment[] {
  if (value === '' || compareTo === '' || value === compareTo) {
    return value === '' ? [] : [{ text: value, diff: false }];
  }
  const segments: TextDiffSegment[] = [];
  const push = (text: string, diff: boolean): void => {
    if (text === '') return;
    const last = segments[segments.length - 1];
    if (last?.diff === diff) {
      segments[segments.length - 1] = { text: last.text + text, diff };
    } else {
      segments.push({ text, diff });
    }
  };
  if (value.length === compareTo.length) {
    for (let i = 0; i < value.length; i += 1) {
      const ch = value[i] ?? '';
      push(ch, ch !== compareTo[i]);
    }
    return segments;
  }
  let prefix = 0;
  while (
    prefix < value.length &&
    prefix < compareTo.length &&
    value[prefix] === compareTo[prefix]
  ) {
    prefix += 1;
  }
  let suffix = 0;
  while (
    suffix < value.length - prefix &&
    suffix < compareTo.length - prefix &&
    value[value.length - 1 - suffix] === compareTo[compareTo.length - 1 - suffix]
  ) {
    suffix += 1;
  }
  push(value.slice(0, prefix), false);
  push(value.slice(prefix, value.length - suffix), true);
  push(value.slice(value.length - suffix), false);
  return segments;
}

/** Bounded Levenshtein distance (returns maxDist + 1 early if exceeded) for catching 1-2 char VIN typos. */
export function boundedEditDistance(a: string, b: string, maxDist: number): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const curr = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const val = Math.min(
        (prev[j] ?? maxDist + 1) + 1,
        (curr[j - 1] ?? maxDist + 1) + 1,
        (prev[j - 1] ?? maxDist + 1) + cost,
      );
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    prev = curr;
  }
  return prev[b.length] ?? maxDist + 1;
}

function isPolicyActiveForVehicle(
  policy: Pick<PolicyView, 'cancelled' | 'cancel_date' | 'end_on' | 'carrier_state'>,
  today: string,
): boolean {
  if (policy.cancelled || policy.cancel_date !== null) return false;
  if (policy.carrier_state?.state === 'cancelada') return false;
  if (policy.end_on !== null && policy.end_on < today) return false;
  return true;
}

/** Derives whether a vehicle is currently insured from its linked policies. */
export function vehicleInsuranceStatus(
  vehicle: Pick<VehicleView, 'id' | 'insured'>,
  policies: readonly Pick<
    PolicyView,
    'vehicle_id' | 'cancelled' | 'cancel_date' | 'end_on' | 'carrier_state'
  >[],
  today: string,
): VehicleStatus {
  const linked = policies.filter((p) => p.vehicle_id === vehicle.id);
  const activeCount = linked.filter((p) => isPolicyActiveForVehicle(p, today)).length;
  if (activeCount > 0) {
    return {
      kind: 'asegurado',
      label: 'Asegurado',
      tone: 'green',
      activePolicyCount: activeCount,
      totalPolicyCount: linked.length,
    };
  }
  return {
    kind: 'no_asegurado',
    label: 'No asegurado',
    tone: linked.length > 0 ? 'red' : 'gray',
    activePolicyCount: 0,
    totalPolicyCount: linked.length,
  };
}

function matchReason(a: VehicleView, b: VehicleView): 'same_plates' | 'similar_vin' | null {
  const plateA = realPlateKey(a.plates);
  const plateB = realPlateKey(b.plates);
  if (plateA !== null && plateA === plateB) return 'same_plates';
  const vinA = normalizeCode(a.vin);
  const vinB = normalizeCode(b.vin);
  if (vinA.length >= 11 && vinB.length >= 11 && boundedEditDistance(vinA, vinB, 2) <= 2) {
    return 'similar_vin';
  }
  return null;
}

function filledFieldCount(v: VehicleView): number {
  let count = 0;
  for (const [field] of MERGEABLE_VEHICLE_FIELDS) {
    const val = v[field];
    if (val !== null && val !== '') count += 1;
  }
  return count;
}

function pickRecommendedKeep(
  group: readonly VehicleView[],
  policies: readonly Pick<
    PolicyView,
    'vehicle_id' | 'cancelled' | 'cancel_date' | 'end_on' | 'carrier_state'
  >[],
  today: string,
): string {
  const ranked = [...group].sort((a, b) => {
    const statusA = vehicleInsuranceStatus(a, policies, today);
    const statusB = vehicleInsuranceStatus(b, policies, today);
    if (statusA.activePolicyCount !== statusB.activePolicyCount) {
      return statusB.activePolicyCount - statusA.activePolicyCount;
    }
    if (statusA.totalPolicyCount !== statusB.totalPolicyCount) {
      return statusB.totalPolicyCount - statusA.totalPolicyCount;
    }
    const fieldsDiff = filledFieldCount(b) - filledFieldCount(a);
    if (fieldsDiff !== 0) return fieldsDiff;
    return b.updated_at.localeCompare(a.updated_at);
  });
  return ranked[0]?.id ?? group[0]?.id ?? '';
}

function computeFieldDiffs(group: readonly VehicleView[]): VehicleDuplicateFieldDiff[] {
  const diffs: VehicleDuplicateFieldDiff[] = [];
  for (const [field, label] of MERGEABLE_VEHICLE_FIELDS) {
    const seen = new Map<string, string>();
    for (const v of group) {
      const raw = v[field];
      const text = raw === null ? '' : String(raw).trim();
      if (text === '') continue;
      if (!seen.has(text)) seen.set(text, v.id);
    }
    if (seen.size > 1) {
      diffs.push({
        field,
        label,
        values: [...seen.entries()].map(([value, vehicleId]) => ({ vehicleId, value })),
      });
    }
  }
  return diffs;
}

/** Finds connected groups of likely duplicate vehicles (same real plates or 1-2 char VIN match). */
export function findDuplicateVehicleGroups(
  vehicles: readonly VehicleView[],
  policies: readonly Pick<
    PolicyView,
    'vehicle_id' | 'cancelled' | 'cancel_date' | 'end_on' | 'carrier_state'
  >[],
  today: string,
): DuplicateVehicleGroup[] {
  if (vehicles.length < 2) return [];
  const visited = new Set<number>();
  const groups: DuplicateVehicleGroup[] = [];

  for (let i = 0; i < vehicles.length; i += 1) {
    if (visited.has(i)) continue;
    const component: number[] = [i];
    visited.add(i);
    let reason: 'same_plates' | 'similar_vin' = 'similar_vin';
    for (const currIdx of component) {
      const curr = vehicles[currIdx];
      if (curr === undefined) continue;
      for (let j = 0; j < vehicles.length; j += 1) {
        if (visited.has(j)) continue;
        const candidate = vehicles[j];
        if (candidate === undefined) continue;
        const matched = matchReason(curr, candidate);
        if (matched !== null) {
          if (matched === 'same_plates') reason = 'same_plates';
          visited.add(j);
          component.push(j);
        }
      }
    }
    if (component.length < 2) continue;
    const members = component
      .map((idx) => vehicles[idx])
      .filter((v): v is VehicleView => v !== undefined);
    const recommendedKeepId = pickRecommendedKeep(members, policies, today);
    const primary = members.find((v) => v.id === recommendedKeepId) ?? members[0];
    const primaryLabel = primary === undefined ? '' : vehicleLabel(primary);
    const summary = primaryLabel === '' ? 'Auto' : primaryLabel;
    groups.push({
      key: members
        .map((v) => v.id)
        .sort()
        .join(':'),
      summary,
      reason,
      vehicles: members,
      recommendedKeepId,
      diffs: computeFieldDiffs(members),
    });
  }
  return groups;
}
