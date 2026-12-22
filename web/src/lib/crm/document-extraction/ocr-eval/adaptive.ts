// Eval only (see ../ocr.eval.ts). Is the second read (sauvola) needed for every photo? Each rule looks
// only at what the first read of one photo found (never at the truth) and says whether that is enough.
// A photo whose first read is enough keeps only it, as the app would (passTexts reuses its text).
import type { ReadFields } from '../types';
import type { Readings } from './passes';
import type { Sample } from './report';
import { fields, type Reader } from './score';

type Enough = (reader: Reader, read: ReadFields<string>) => boolean;

const sure = (read: ReadFields<string>, key: string): boolean => read[key]?.status === 'leido';

/** Always "review" by design (the INE gives only 10 of its 13 characters): never a reason to reread. */
const ALWAYS_REVIEW = new Set(['rfc']);

/** Fields a usable reading of each document has, from either side of an INE. */
const CORE: Readonly<Record<Reader, readonly string[]>> = {
  ine: ['first_names', 'last_name_1', 'birth_date'],
  vehiculo: ['vin', 'brand', 'model_year'],
  poliza: [],
  domicilio: ['street', 'postal_code'],
};

export const RULES: Readonly<Record<string, Enough>> = {
  /** A check digit passed: the CURP (INE front) or the VIN (vehicle documents). */
  'check digit': (_reader, read) => sure(read, 'curp') || sure(read, 'vin'),
  /** Every core field of the document was read for sure. */
  'core sure': (reader, read) => CORE[reader].every((key) => sure(read, key)),
  /** Nothing to review and at least four fields found. */
  'nothing to review': (_reader, read) => {
    const found = Object.entries(read).filter(([key]) => !ALWAYS_REVIEW.has(key));
    return found.length >= 4 && found.every(([, value]) => value?.status === 'leido');
  },
};

function firstOnly(file: Readings): Readings {
  return file.recta === undefined ? file : { recta: file.recta };
}

/** The samples with the extra reads dropped from every photo whose first read is enough. */
export function adaptive(samples: readonly Sample[], enough: Enough, today: Date): Sample[] {
  return samples.map((sample) => ({
    ...sample,
    files: sample.files.map((file) => {
      const first = fields(sample.item.reader, file.recta?.text ?? '', today);
      return enough(sample.item.reader, first) ? firstOnly(file) : file;
    }),
  }));
}

/** Share of photos that still need the second read under a rule. */
export function rereadShare(samples: readonly Sample[], after: readonly Sample[]): number {
  const photos = samples.flatMap((s) => s.files).filter((f) => f.sauvola !== undefined).length;
  const kept = after.flatMap((s) => s.files).filter((f) => f.sauvola !== undefined).length;
  return photos === 0 ? 0 : kept / photos;
}
