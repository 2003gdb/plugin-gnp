import { nameWords, titleCase } from './text';
import { read, type PersonField, type ReadFields } from './types';

type Fields = ReadFields<PersonField>;

const STATE_ABBREVIATIONS: Readonly<Record<string, string>> = {
  AGS: 'Aguascalientes',
  BC: 'Baja California',
  BCS: 'Baja California Sur',
  CAMP: 'Campeche',
  CHIS: 'Chiapas',
  CHIH: 'Chihuahua',
  CDMX: 'Ciudad de México',
  DF: 'Ciudad de México',
  COAH: 'Coahuila',
  COL: 'Colima',
  DGO: 'Durango',
  GTO: 'Guanajuato',
  GRO: 'Guerrero',
  HGO: 'Hidalgo',
  JAL: 'Jalisco',
  MEX: 'Estado de México',
  MICH: 'Michoacán',
  MOR: 'Morelos',
  NAY: 'Nayarit',
  NL: 'Nuevo León',
  OAX: 'Oaxaca',
  PUE: 'Puebla',
  QRO: 'Querétaro',
  QROO: 'Quintana Roo',
  SLP: 'San Luis Potosí',
  SIN: 'Sinaloa',
  SON: 'Sonora',
  TAB: 'Tabasco',
  TAMPS: 'Tamaulipas',
  TLAX: 'Tlaxcala',
  VER: 'Veracruz',
  YUC: 'Yucatán',
  ZAC: 'Zacatecas',
};

const STREET = /^(.*?)\s+(\d+[A-Z]?|S\/?N)(?:\s+(?:INT|DEPTO|DEP)\.?\s*([A-Z0-9-]+))?$/u;
export function streetLine(line: string): Fields {
  const m = STREET.exec(line);
  if (m === null) return { street: read(titleCase(line), false) };
  const out: Fields = {
    street: read(titleCase(m[1] ?? ''), true),
    ext_number: read(m[2] ?? '', true),
  };
  return m[3] === undefined ? out : { ...out, int_number: read(m[3], true) };
}

export function placeLine(line: string): Fields {
  const [municipality, state] = line.split(',').map((part) => part.replace(/\.$/u, '').trim());
  // A municipality never has digits: a line with a postal code is the colony, read in the wrong place.
  // Stray marks around it ("NE ECATEPEC") are cut and leave it to review.
  const words =
    municipality === undefined || /\d/u.test(municipality) ? undefined : nameWords(municipality);
  const out: Fields =
    words === undefined || words.value === ''
      ? {}
      : { municipality: read(words.value, !words.noisy) };
  if (state === undefined || state === '') return out;
  // "MEX. o": OCR noise after the abbreviation is ignored.
  const abbreviation = (text: string): string | undefined =>
    STATE_ABBREVIATIONS[text.replace(/\./gu, '')];
  const full = abbreviation(state) ?? abbreviation(state.split(/\s+/u)[0] ?? '');
  return {
    ...out,
    state: read(full ?? titleCase(state), full !== undefined),
    country: read('México', true),
  };
}
