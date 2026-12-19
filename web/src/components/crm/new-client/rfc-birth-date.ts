// With only a policy uploaded (no INE), its RFC still gives the client's birth date, and the RFC itself
// for a saved client that has none. Saved data is never overwritten. The RFC must pass its check digit
// and its letters must match the client's name (the policyholder can be someone else, such as a parent).
import { mexicoToday } from '@/lib/crm/carrier-calendar';
import type { ReadValue } from '@/lib/crm/document-extraction/types';
import { birthDateFromRfc, rfcCheckDigitOk, rfcMatchesName } from '@/lib/crm/identity-hints';

type Values = Record<string, string>;

interface SavedPerson {
  readonly rfc?: string | null | undefined;
  readonly birth_date?: string | null | undefined;
  readonly first_names?: string | null | undefined;
  readonly last_name_1?: string | null | undefined;
  readonly last_name_2?: string | null | undefined;
}

const blank = (value: string | null | undefined): boolean => (value ?? '').trim() === '';

export function withRfcBirthDate(
  person: Values,
  inputs: { policyRfc?: ReadValue | undefined; saved?: SavedPerson | undefined },
  today: string = mexicoToday(),
): Values {
  const { policyRfc, saved } = inputs;
  const out = { ...person };
  const name = saved ?? out;
  const trusted = (rfc: string): boolean => rfcCheckDigitOk(rfc) && rfcMatchesName(rfc, name);
  if (
    saved !== undefined &&
    blank(saved.rfc) &&
    out['rfc'] === undefined &&
    policyRfc?.status === 'leido' &&
    trusted(policyRfc.value)
  )
    out['rfc'] = policyRfc.value;
  if (out['birth_date'] !== undefined || !blank(saved?.birth_date)) return out;
  const rfc = out['rfc'] ?? saved?.rfc ?? '';
  if (!trusted(rfc)) return out;
  const born = birthDateFromRfc(rfc, today);
  if (born !== null) out['birth_date'] = born;
  return out;
}
