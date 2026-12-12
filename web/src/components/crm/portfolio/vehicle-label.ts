// Shared vehicle display label helper (pure, usable from lib and UI without client boundary).
import type { VehicleView } from '@/lib/crm/portfolio-types';

export function vehicleLabel(
  v: Pick<VehicleView, 'brand' | 'description' | 'model_year' | 'plates'>,
): string {
  return [v.brand, v.description, v.model_year, v.plates].filter((x) => x !== null).join(' ');
}
