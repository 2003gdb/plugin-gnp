// What the CURP and the RFC already say about a person, so the agent does not type it twice.
// Only suggestions: nothing is saved until the agent accepts one.

export interface IdentityHints {
  readonly birth_date?: string;
  readonly gender?: 'femenino' | 'masculino';
  readonly person_type?: 'fisica' | 'moral';
  readonly incorporation_date?: string;
  readonly nationality?: string;
  readonly birth_country?: string;
  /** The name on the tax record: the person's own name once they have an RFC. */
  readonly fiscal_name?: string;
}

const CURP = /^[A-Z]{4}(\d{2})(\d{2})(\d{2})([HMX])([A-Z]{2})[A-Z]{3}([A-Z0-9])\d$/;
const RFC_PERSON = /^[A-ZÑ&]{4}(\d{2})(\d{2})(\d{2})[A-Z0-9]{3}$/;
const RFC_COMPANY = /^[A-ZÑ&]{3}(\d{2})(\d{2})(\d{2})[A-Z0-9]{3}$/;

/** YYYY-MM-DD when the day exists in the calendar, else null. */
function isoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const real =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return real ? date.toISOString().slice(0, 10) : null;
}

/** An RFC has two digits for the year: the 2000s up to this year, the 1900s after it. */
function rfcYear(twoDigits: number, today: string): number {
  return twoDigits <= Number(today.slice(2, 4)) ? 2000 + twoDigits : 1900 + twoDigits;
}

function fromCurp(curp: string): IdentityHints {
  const match = CURP.exec(curp);
  if (match === null) return {};
  const [, yy, mm, dd, sex, state, homoclave] = match;
  // The 17th character is a digit for people born up to 1999 and a letter from 2000 on.
  const century = /\d/.test(homoclave ?? '') ? 1900 : 2000;
  const birth = isoDate(century + Number(yy), Number(mm), Number(dd));
  const abroad = state === 'NE';
  return {
    ...(birth === null ? {} : { birth_date: birth }),
    ...(sex === 'H' ? { gender: 'masculino' as const } : {}),
    ...(sex === 'M' ? { gender: 'femenino' as const } : {}),
    person_type: 'fisica',
    ...(abroad ? {} : { nationality: 'Mexicana', birth_country: 'México' }),
  };
}

export function identityHints(
  person: { readonly curp: string | null; readonly rfc: string | null; readonly name?: string },
  today: string,
): IdentityHints {
  const curp = (person.curp ?? '').trim().toUpperCase();
  const rfc = (person.rfc ?? '').trim().toUpperCase();
  const hints: { -readonly [K in keyof IdentityHints]: IdentityHints[K] } = fromCurp(curp);
  const company = RFC_COMPANY.exec(rfc);
  const individual = RFC_PERSON.exec(rfc);
  if (company !== null) {
    hints.person_type ??= 'moral';
    const [, yy, mm, dd] = company;
    const founded = isoDate(rfcYear(Number(yy), today), Number(mm), Number(dd));
    if (founded !== null) hints.incorporation_date = founded;
  } else if (individual !== null) {
    hints.person_type ??= 'fisica';
    const [, yy, mm, dd] = individual;
    const born = isoDate(rfcYear(Number(yy), today), Number(mm), Number(dd));
    if (born !== null) hints.birth_date ??= born;
  }
  if (company !== null || individual !== null) {
    const name = (person.name ?? '').trim();
    if (name !== '') hints.fiscal_name = name;
  }
  return hints;
}
