// Mexican states and SEPOMEX 2-digit postal-code prefixes for normalizing domicile and circulation state.
import { fold } from './text';

const POSTAL_PREFIX_TO_STATE: Readonly<Record<string, string>> = {
  '01': 'Ciudad de México',
  '02': 'Ciudad de México',
  '03': 'Ciudad de México',
  '04': 'Ciudad de México',
  '05': 'Ciudad de México',
  '06': 'Ciudad de México',
  '07': 'Ciudad de México',
  '08': 'Ciudad de México',
  '09': 'Ciudad de México',
  '10': 'Ciudad de México',
  '11': 'Ciudad de México',
  '12': 'Ciudad de México',
  '13': 'Ciudad de México',
  '14': 'Ciudad de México',
  '15': 'Ciudad de México',
  '16': 'Ciudad de México',
  '20': 'Aguascalientes',
  '21': 'Baja California',
  '22': 'Baja California',
  '23': 'Baja California Sur',
  '24': 'Campeche',
  '25': 'Coahuila',
  '26': 'Coahuila',
  '27': 'Coahuila',
  '28': 'Colima',
  '29': 'Chiapas',
  '30': 'Chiapas',
  '31': 'Chihuahua',
  '32': 'Chihuahua',
  '33': 'Chihuahua',
  '34': 'Durango',
  '35': 'Durango',
  '36': 'Guanajuato',
  '37': 'Guanajuato',
  '38': 'Guanajuato',
  '39': 'Guerrero',
  '40': 'Guerrero',
  '41': 'Guerrero',
  '42': 'Hidalgo',
  '43': 'Hidalgo',
  '44': 'Jalisco',
  '45': 'Jalisco',
  '46': 'Jalisco',
  '47': 'Jalisco',
  '48': 'Jalisco',
  '49': 'Jalisco',
  '50': 'Estado de México',
  '51': 'Estado de México',
  '52': 'Estado de México',
  '53': 'Estado de México',
  '54': 'Estado de México',
  '55': 'Estado de México',
  '56': 'Estado de México',
  '57': 'Estado de México',
  '58': 'Michoacán',
  '59': 'Michoacán',
  '60': 'Michoacán',
  '61': 'Michoacán',
  '62': 'Morelos',
  '63': 'Nayarit',
  '64': 'Nuevo León',
  '65': 'Nuevo León',
  '66': 'Nuevo León',
  '67': 'Nuevo León',
  '68': 'Oaxaca',
  '69': 'Oaxaca',
  '70': 'Oaxaca',
  '71': 'Oaxaca',
  '72': 'Puebla',
  '73': 'Puebla',
  '74': 'Puebla',
  '75': 'Puebla',
  '76': 'Querétaro',
  '77': 'Quintana Roo',
  '78': 'San Luis Potosí',
  '79': 'San Luis Potosí',
  '80': 'Sinaloa',
  '81': 'Sinaloa',
  '82': 'Sinaloa',
  '83': 'Sonora',
  '84': 'Sonora',
  '85': 'Sonora',
  '86': 'Tabasco',
  '87': 'Tamaulipas',
  '88': 'Tamaulipas',
  '89': 'Tamaulipas',
  '90': 'Tlaxcala',
  '91': 'Veracruz',
  '92': 'Veracruz',
  '93': 'Veracruz',
  '94': 'Veracruz',
  '95': 'Veracruz',
  '96': 'Veracruz',
  '97': 'Yucatán',
  '98': 'Zacatecas',
  '99': 'Zacatecas',
};

const STATE_ALIASES: Readonly<Record<string, string>> = {
  AGUASCALIENTES: 'Aguascalientes',
  AGS: 'Aguascalientes',
  'BAJA CALIFORNIA': 'Baja California',
  BC: 'Baja California',
  'BAJA CALIFORNIA SUR': 'Baja California Sur',
  BCS: 'Baja California Sur',
  CAMPECHE: 'Campeche',
  CAMP: 'Campeche',
  CHIAPAS: 'Chiapas',
  CHIS: 'Chiapas',
  CHIHUAHUA: 'Chihuahua',
  CHIH: 'Chihuahua',
  'CIUDAD DE MEXICO': 'Ciudad de México',
  CDMX: 'Ciudad de México',
  'DISTRITO FEDERAL': 'Ciudad de México',
  DF: 'Ciudad de México',
  COAHUILA: 'Coahuila',
  'COAHUILA DE ZARAGOZA': 'Coahuila',
  COAH: 'Coahuila',
  COLIMA: 'Colima',
  COL: 'Colima',
  DURANGO: 'Durango',
  DGO: 'Durango',
  'ESTADO DE MEXICO': 'Estado de México',
  'EDO DE MEXICO': 'Estado de México',
  'EDO MEX': 'Estado de México',
  EDOMEX: 'Estado de México',
  MEX: 'Estado de México',
  GUANAJUATO: 'Guanajuato',
  GTO: 'Guanajuato',
  GUERRERO: 'Guerrero',
  GRO: 'Guerrero',
  HIDALGO: 'Hidalgo',
  HGO: 'Hidalgo',
  JALISCO: 'Jalisco',
  JAL: 'Jalisco',
  MICHOACAN: 'Michoacán',
  'MICHOACAN DE OCAMPO': 'Michoacán',
  MICH: 'Michoacán',
  MORELOS: 'Morelos',
  MOR: 'Morelos',
  NAYARIT: 'Nayarit',
  NAY: 'Nayarit',
  'NUEVO LEON': 'Nuevo León',
  NL: 'Nuevo León',
  OAXACA: 'Oaxaca',
  OAX: 'Oaxaca',
  PUEBLA: 'Puebla',
  PUE: 'Puebla',
  QUERETARO: 'Querétaro',
  'QUERETARO DE ARTEAGA': 'Querétaro',
  QRO: 'Querétaro',
  'QUINTANA ROO': 'Quintana Roo',
  QROO: 'Quintana Roo',
  'SAN LUIS POTOSI': 'San Luis Potosí',
  SLP: 'San Luis Potosí',
  SINALOA: 'Sinaloa',
  SIN: 'Sinaloa',
  SONORA: 'Sonora',
  SON: 'Sonora',
  TABASCO: 'Tabasco',
  TAB: 'Tabasco',
  TAMAULIPAS: 'Tamaulipas',
  TAMPS: 'Tamaulipas',
  TLAXCALA: 'Tlaxcala',
  TLAX: 'Tlaxcala',
  VERACRUZ: 'Veracruz',
  'VERACRUZ DE IGNACIO DE LA LLAVE': 'Veracruz',
  VER: 'Veracruz',
  YUCATAN: 'Yucatán',
  YUC: 'Yucatán',
  ZACATECAS: 'Zacatecas',
  ZAC: 'Zacatecas',
};

const MENTION_ENTRIES: readonly (readonly [string, string])[] = Object.entries(STATE_ALIASES)
  .filter(([key]) => key.length >= 4)
  .sort((a, b) => b[0].length - a[0].length);

/** State implied by a 5-digit Mexican postal code (SEPOMEX prefix). */
export function stateFromPostalCode(postalCode: string | undefined): string | undefined {
  if (postalCode === undefined) return undefined;
  const digits = postalCode.trim();
  if (!/^\d{5}$/u.test(digits)) return undefined;
  return POSTAL_PREFIX_TO_STATE[digits.slice(0, 2)];
}

/**
 * Normalizes a printed Mexican state name or abbreviation. Bare "México" is ambiguous (country vs
 * Estado de México), so it resolves through the postal code when available.
 */
export function normalizeMexicanState(raw: string, postalCode?: string): string | undefined {
  const key = fold(raw)
    .replace(/[.,]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
  if (key === '') return stateFromPostalCode(postalCode);
  const direct = STATE_ALIASES[key];
  if (direct !== undefined) return direct;
  if (key === 'MEXICO') return stateFromPostalCode(postalCode) ?? 'Estado de México';
  return stateFromPostalCode(postalCode);
}

/** Finds a Mexican state mentioned in a document header (e.g. tarjeta de circulación). */
export function findMexicanStateMention(raw: string): string | undefined {
  const folded = fold(raw).replace(/[.,]/gu, ' ');
  for (const [alias, canonical] of MENTION_ENTRIES) {
    if (new RegExp(`\\b${alias.replace(/\s+/gu, '\\s+')}\\b`, 'u').test(folded)) return canonical;
  }
  return undefined;
}
