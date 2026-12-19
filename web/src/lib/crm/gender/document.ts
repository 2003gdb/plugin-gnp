import { curpGender, findCurp } from '../document-extraction/curp';
import type { ReadValue } from '../document-extraction/types';
import { isGender, type Gender } from './rules';

export interface GenderDocuments {
  readonly curp?: string | null | undefined;
  readonly ineGender?: ReadValue | null | undefined;
}

function genderFromCurp(curp: string | null | undefined): Gender | 'pending' | undefined {
  const value = curp?.trim().toUpperCase() ?? '';
  if (value === '') return undefined;
  const read = findCurp(value);
  if (read?.value !== value || read.status !== 'leido') return 'pending';
  return curpGender(value) ?? 'pending';
}

/** A conflicting, unspecified or doubtful document blocks fallback to a name. */
export function documentGender({
  curp,
  ineGender,
}: GenderDocuments): Gender | 'pending' | undefined {
  const fromCurp = genderFromCurp(curp);
  if (fromCurp === 'pending' || ineGender == null) return fromCurp;
  if (ineGender.status !== 'leido' || !isGender(ineGender.value)) return 'pending';
  return fromCurp !== undefined && ineGender.value !== fromCurp ? 'pending' : ineGender.value;
}
