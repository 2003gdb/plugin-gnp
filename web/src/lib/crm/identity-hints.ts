// RFC checks mirrored in Postgres (rfc_check_digit_ok, rfc_matches_name, adult_birth_date).
// rfc-match-cases.json keeps rfcMatchesName and public.rfc_matches_name equal.
const RFC_PERSON = /^[A-ZÑ&]{4}(\d{2})(\d{2})(\d{2})[A-Z0-9]{3}$/;
const RFC_COMPANY = /^[A-ZÑ&]{3}(\d{2})(\d{2})(\d{2})[A-Z0-9]{3}$/;

/** YYYY-MM-DD when the day exists in the calendar, else null. */
function isoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const real =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return real ? date.toISOString().slice(0, 10) : null;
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

// Words the SAT skips before taking a surname's or given name's initial.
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
  const given = words(name.first_names).filter((word) => !PARTICLES.has(word));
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
