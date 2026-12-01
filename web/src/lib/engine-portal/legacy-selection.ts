import type { LegacyAssociation } from './legacy-links';
import type { PortalResult } from './result';

export interface LegacyChoice {
  readonly selected: string;
  readonly confirmed: boolean;
}
/** Refresh changes only the new selection, never the already submitted action used for a retry. */
export function refreshedLegacyChoice(
  choice: LegacyChoice,
  view: PortalResult<LegacyAssociation>,
): LegacyChoice {
  const stillVisible =
    view.ok &&
    view.value.link === null &&
    view.value.candidates.some((row) => row.id === choice.selected);
  return { selected: stillVisible ? choice.selected : '', confirmed: false };
}
export function eligibleLegacyChoice(
  choice: LegacyChoice,
  view: PortalResult<LegacyAssociation>,
): boolean {
  return (
    view.ok &&
    view.value.link === null &&
    choice.selected !== '' &&
    choice.confirmed &&
    view.value.candidates.some((row) => row.id === choice.selected)
  );
}
