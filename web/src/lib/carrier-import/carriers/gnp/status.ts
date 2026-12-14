// GNP renewal status words mapped to the canonical renewal status.
import { normalizeHeaderKey, normalizeStatusText } from '../../core/values.ts';
import type { CanonicalRenewalStatus } from '../../types.ts';

/** Maps a GNP renewal status label to the canonical renewal status union. */
export function normalizeRenewalStatus(raw: string): CanonicalRenewalStatus {
  const key = normalizeHeaderKey(normalizeStatusText(raw));
  if (key === 'RENOVADA') return 'renovada';
  if (key === 'SIN RENOVACION AGIL') return 'sin_renovacion_agil';
  if (key === 'CANCELADA NO RENOVABLE') return 'cancelada_no_renovable';
  if (key === 'POR RENOVAR') return 'por_renovar';
  return 'otro';
}
