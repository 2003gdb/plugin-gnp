// Checks an address read from a document against the SEPOMEX catalog (see SOURCE.md): a postal code
// fixes its municipality and a short list of colonies. When the printed colony or municipality fits
// the code, all three are confirmed and take the catalog's spelling; when neither fits, the code or
// the reading is wrong and they go to review. Pure: the caller loads the catalog file (catalog.ts).
import { fold } from '../document-extraction/text';
import {
  read,
  type PersonField,
  type ReadFields,
  type ReadValue,
} from '../document-extraction/types';
import { editDistance } from '../fuzzy';

/** Postal code → [municipality, ...colonies], one file per 2-digit prefix. */
export type PostalFile = Readonly<Record<string, readonly string[]>>;

type Fields = ReadFields<PersonField>;

/** "Centro (Área 1)" → "Centro": the INE prints colonies without the catalog's area notes. */
const withoutNotes = (name: string): string => name.replace(/\s*\([^)]*\)/gu, '').trim();

const squashed = (text: string): string => fold(withoutNotes(text)).replace(/[^A-Z0-9Ñ]/gu, '');

/** Share of edits allowed: "ECATEPECDEMORELOS" still matches with stray letters around it. */
const TOLERANCE = 0.2;

/** Same name despite OCR noise: few edits for its length, or the catalog name inside the reading. */
export function sameName(reading: string, official: string): boolean {
  const [a, b] = [squashed(reading), squashed(official)];
  if (a === '' || b === '') return false;
  if (b.length >= 6 && a.includes(b)) return true;
  const allowed = Math.floor(TOLERANCE * Math.max(a.length, b.length));
  return editDistance(a, b, allowed) <= allowed;
}

function closestColony(colonies: readonly string[], reading: ReadValue | undefined) {
  if (reading === undefined) return undefined;
  const found = colonies.find((colony) => sameName(reading.value, colony));
  return found === undefined ? undefined : withoutNotes(found);
}

/** The address fields corrected and confirmed by the catalog file holding their postal code. */
export function checkAddress(fields: Fields, file: PostalFile): Fields {
  const code = fields.postal_code;
  if (code === undefined || !/^\d{5}$/u.test(code.value)) return fields;
  const entry = file[code.value];
  if (entry === undefined) return { ...fields, postal_code: read(code.value, false) };
  const [municipality = '', ...colonies] = entry;
  const printed = fields.municipality;
  const fitsMunicipality = printed !== undefined && sameName(printed.value, municipality);
  const colony = closestColony(colonies, fields.colony);
  const confirmed = fitsMunicipality || colony !== undefined;
  const contradicted = !confirmed && (printed !== undefined || fields.colony !== undefined);
  const out: Fields = {
    ...fields,
    postal_code: read(code.value, confirmed || (code.status === 'leido' && !contradicted)),
    municipality:
      fitsMunicipality || printed === undefined
        ? read(municipality, confirmed)
        : read(printed.value, false),
  };
  const [only] = colonies;
  if (colony !== undefined) out.colony = read(colony, true);
  else if (fields.colony !== undefined) out.colony = read(fields.colony.value, false);
  else if (colonies.length === 1 && only !== undefined)
    out.colony = read(withoutNotes(only), false);
  return out;
}
