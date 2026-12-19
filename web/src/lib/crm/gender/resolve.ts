import { cdmxCompoundGender, cdmxGender } from './cdmx';
import { documentGender, type GenderDocuments } from './document';
import { isConnector, parseGivenNames, type Gender } from './rules';

export type { Gender } from './rules';

export interface GenderInput extends GenderDocuments {
  readonly firstNames?: string | null | undefined;
  readonly storedGender?: string | null | undefined;
  readonly personType?: string | null | undefined;
}

export interface GenderSources {
  readonly document: boolean;
  readonly cdmx: boolean;
  readonly genderize: boolean;
}

export type GenderResolution =
  | { readonly kind: 'suggestion'; readonly gender: Gender; readonly source: 'document' | 'cdmx' }
  | { readonly kind: 'remote'; readonly name: string }
  | { readonly kind: 'pending' };

export const genderSources: GenderSources = { document: true, cdmx: true, genderize: true };
const pending = { kind: 'pending' } as const;

function resolveSingleName(name: string, sources: GenderSources): GenderResolution {
  const local = sources.cdmx ? cdmxGender(name) : undefined;
  if (local === 'pending') return pending;
  if (local !== undefined) return { kind: 'suggestion', gender: local, source: 'cdmx' };
  return sources.genderize ? { kind: 'remote', name } : pending;
}

function resolveName(
  firstNames: string | null | undefined,
  sources: GenderSources,
): GenderResolution {
  const names = parseGivenNames(firstNames ?? '');
  if (names === null || names.some(isConnector)) return pending;
  if (names.length === 1 && names[0] !== undefined) return resolveSingleName(names[0], sources);
  const agreed = sources.cdmx ? cdmxCompoundGender(names) : undefined;
  return agreed === undefined ? pending : { kind: 'suggestion', gender: agreed, source: 'cdmx' };
}

/** Returns a transient hint or an eligible remote request. This module never writes a CRM value. */
export function resolveGender(
  input: GenderInput,
  sources: GenderSources = genderSources,
): GenderResolution {
  if (input.personType === 'moral' || (input.storedGender?.trim() ?? '') !== '') return pending;
  const document = documentGender(input);
  if (document === 'pending') return pending;
  if (sources.document && document !== undefined)
    return { kind: 'suggestion', gender: document, source: 'document' };
  return resolveName(input.firstNames, sources);
}
