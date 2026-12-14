// The only list of supported insurers. Adding one = a new folder under carriers/ + a line here.
import { gnpCarrier } from './carriers/gnp/index.ts';
import { qualitasCarrier } from './carriers/qualitas/index.ts';
import { normalizeHeaderKey } from './core/values.ts';
import type { CarrierSpec, ReportSpec } from './spec.ts';
import type { CarrierId } from './types.ts';

export const CARRIERS: readonly CarrierSpec[] = [gnpCarrier, qualitasCarrier];

/** Looks up one report of one carrier by its carrier-specific id. */
export function findReport(
  carriers: readonly CarrierSpec[],
  carrierId: CarrierId,
  sourceReport: string,
): { readonly carrier: CarrierSpec; readonly report: ReportSpec } | null {
  const carrier = carriers.find((c) => c.id === carrierId);
  const report = carrier?.reports.find((r) => r.sourceReport === sourceReport);
  return carrier !== undefined && report !== undefined ? { carrier, report } : null;
}

/** Carrier for a stored carrier name (id, label or alias; accents and case ignored). */
export function findCarrierByName(name: string | null | undefined): CarrierSpec | null {
  if (name === null || name === undefined) return null;
  const key = normalizeHeaderKey(name);
  return (
    CARRIERS.find((c) =>
      [c.id, c.label, ...c.aliases].some((candidate) => normalizeHeaderKey(candidate) === key),
    ) ?? null
  );
}
