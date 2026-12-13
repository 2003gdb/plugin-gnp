// Countries for the nationality and country fields: Spanish names (from the browser's own list, so
// none is typed by hand), the ones agents meet most first, each with its flag.

/** ISO 3166-1 codes. The first ones are the most common among the agents' clients. */
const COMMON = ['MX', 'US', 'CA', 'ES', 'CO', 'AR', 'VE', 'CU', 'GT', 'PE', 'CL', 'EC', 'HN', 'SV'];
const REST =
  'AD AE AF AG AL AM AO AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CD CF CG CH CI CM CN CR CV CY CZ DE DJ DK DM DO DZ EE EG ER ET FI FJ FR GA GB GD GE GH GM GN GQ GR GW GY HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KM KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MK ML MM MN MR MT MU MV MW MY MZ NA NE NG NI NL NO NP NZ OM PA PG PH PK PL PR PT PY QA RO RS RU RW SA SD SE SG SI SK SL SN SO SR SS SY TG TH TN TR TT TW TZ UA UG UY UZ VA VN YE ZA ZM ZW'.split(
    ' ',
  );

const names = new Intl.DisplayNames(['es'], { type: 'region' });
const nameOf = (code: string): string => names.of(code) ?? code;

/** The flag of a country (two regional-indicator letters; some systems show the letters instead). */
export const flagOf = (code: string): string =>
  String.fromCodePoint(0x1f1a5 + code.charCodeAt(0), 0x1f1a5 + code.charCodeAt(1));

const rest = REST.map((code) => ({ code, name: nameOf(code) })).sort((a, b) =>
  a.name.localeCompare(b.name, 'es'),
);
const COUNTRIES = [...COMMON.map((code) => ({ code, name: nameOf(code) })), ...rest];

export const COUNTRY_NAMES: readonly string[] = COUNTRIES.map((country) => country.name);

const FLAG_BY_COUNTRY = new Map(COUNTRIES.map((c) => [c.name.toLowerCase(), flagOf(c.code)]));

/** [nationality, country code], the common ones first. */
const NATIONALITIES: readonly (readonly [string, string])[] = [
  ['Mexicana', 'MX'],
  ['Estadounidense', 'US'],
  ['Canadiense', 'CA'],
  ['Española', 'ES'],
  ['Colombiana', 'CO'],
  ['Argentina', 'AR'],
  ['Venezolana', 'VE'],
  ['Cubana', 'CU'],
  ['Guatemalteca', 'GT'],
  ['Peruana', 'PE'],
  ['Chilena', 'CL'],
  ['Ecuatoriana', 'EC'],
  ['Hondureña', 'HN'],
  ['Salvadoreña', 'SV'],
  ['Nicaragüense', 'NI'],
  ['Costarricense', 'CR'],
  ['Panameña', 'PA'],
  ['Dominicana', 'DO'],
  ['Boliviana', 'BO'],
  ['Paraguaya', 'PY'],
  ['Uruguaya', 'UY'],
  ['Brasileña', 'BR'],
  ['Haitiana', 'HT'],
  ['Francesa', 'FR'],
  ['Alemana', 'DE'],
  ['Italiana', 'IT'],
  ['Portuguesa', 'PT'],
  ['Británica', 'GB'],
  ['Neerlandesa', 'NL'],
  ['Suiza', 'CH'],
  ['Rusa', 'RU'],
  ['Ucraniana', 'UA'],
  ['China', 'CN'],
  ['Japonesa', 'JP'],
  ['Coreana', 'KR'],
  ['India', 'IN'],
  ['Libanesa', 'LB'],
  ['Israelí', 'IL'],
  ['Turca', 'TR'],
  ['Australiana', 'AU'],
  ['Egipcia', 'EG'],
  ['Marroquí', 'MA'],
  ['Sudafricana', 'ZA'],
];

export const NATIONALITY_NAMES: readonly string[] = NATIONALITIES.map(([name]) => name);

const FLAG_BY_NATIONALITY = new Map(
  NATIONALITIES.map(([n, code]) => [n.toLowerCase(), flagOf(code)]),
);

/** The flag of a country or nationality name, if it is in the lists. */
export const flagFor = (kind: 'country' | 'nationality', name: string): string | undefined =>
  (kind === 'country' ? FLAG_BY_COUNTRY : FLAG_BY_NATIONALITY).get(name.trim().toLowerCase());
