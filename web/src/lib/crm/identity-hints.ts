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

const RFC_CHARS = '0123456789ABCDEFGHIJKLMN&OPQRSTUVWXYZ Ñ';

/** The SAT check digit (last character) matches the other 12: the RFC was written or read right. */
export function rfcCheckDigitOk(raw: string): boolean {
  const rfc = raw.trim().toUpperCase();
  if (!RFC_PERSON.test(rfc) && !RFC_COMPANY.test(rfc)) return false;
  const base = rfc.length === 12 ? ` ${rfc.slice(0, 11)}` : rfc.slice(0, 12);
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += RFC_CHARS.indexOf(base.charAt(i)) * (13 - i);
  const rest = sum % 11;
  const digit = rest === 0 ? '0' : rest === 1 ? 'A' : String(11 - rest);
  return rfc.endsWith(digit);
}

// Words the SAT skips before taking a surname's initial.
const PARTICLES = new Set(
  'DA DAS DE DEL DER DI DIE EL LA LAS LE LES LOS MAC MC VAN VON Y'.split(' '),
);
const COMMON_FIRST = new Set(['JOSE', 'J', 'MARIA', 'MA', 'M']);

const words = (text: string | null | undefined): string[] =>
  (text ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/[^A-Z ]/gu, ' ')
    .split(' ')
    .filter((word) => word !== '');

/**
 * Whether the RFC's letters belong to this name: 1st = paternal surname, 3rd = maternal surname, 4th =
 * given name (the second one after José or María). SAT writes X for a missing or replaced letter.
 */
export function rfcMatchesName(
  raw: string,
  name: {
    readonly first_names?: string | null | undefined;
    readonly last_name_1?: string | null | undefined;
    readonly last_name_2?: string | null | undefined;
  },
): boolean {
  const rfc = raw.trim().toUpperCase();
  if (!RFC_PERSON.test(rfc)) return false;
  const surname = (text: string | null | undefined): string =>
    words(text)
      .find((word) => !PARTICLES.has(word))
      ?.charAt(0) ?? '';
  const given = words(name.first_names);
  const first = (given.length > 1 && COMMON_FIRST.has(given[0] ?? '') ? given[1] : given[0]) ?? '';
  const expected = [surname(name.last_name_1), surname(name.last_name_2), first.charAt(0)];
  if (expected[0] === '' || expected[2] === '') return false;
  return [0, 2, 3].every((at, i) => rfc.charAt(at) === 'X' || rfc.charAt(at) === expected[i]);
}

const fullYears = (birth: string, today: string): number =>
  Number(today.slice(0, 4)) - Number(birth.slice(0, 4)) - (today.slice(5) < birth.slice(5) ? 1 : 0);

/**
 * Birth date of a persona física from the 13-character RFC (AAMMDD after the 4 letters). The year has
 * two digits, so the century is the one that makes an adult (18 to 99 years old on `today`); when
 * neither or both do, the date is unknown rather than guessed.
 */
export function birthDateFromRfc(raw: string, today: string): string | null {
  const match = RFC_PERSON.exec(raw.trim().toUpperCase());
  if (match === null) return null;
  const [, yy, mm, dd] = match;
  const adults = [1900, 2000]
    .map((century) => isoDate(century + Number(yy), Number(mm), Number(dd)))
    .filter((born): born is string => born !== null && born <= today)
    .filter((born) => fullYears(born, today) >= 18 && fullYears(born, today) <= 99);
  return adults.length === 1 ? (adults[0] ?? null) : null;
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
    const born = birthDateFromRfc(rfc, today);
    if (born !== null) hints.birth_date ??= born;
  }
  if (company !== null || individual !== null) {
    const name = (person.name ?? '').trim();
    if (name !== '') hints.fiscal_name = name;
  }
  return hints;
}
