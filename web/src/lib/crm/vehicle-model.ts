// Brand + model ("VW Jetta") read from a car's brand and its insurer description
// ("JETTA TRENDLINE L5 2.5 STD"). Null when the description does not name a model clearly.
import type { VehicleView } from './portfolio-types';

/** Brands written in capitals, or with a display name of their own. */
const BRAND_DISPLAY: Readonly<Record<string, string>> = {
  VW: 'VW',
  VOLKSWAGEN: 'VW',
  'VW GOLF': 'VW',
  BMW: 'BMW',
  GM: 'GM',
  MG: 'MG',
  BYD: 'BYD',
  JAC: 'JAC',
  CF: 'CFMoto',
  MV: 'MV Agusta',
  CRYSLER: 'Chrysler',
  'MERCEDES BENZ': 'Mercedes-Benz',
};

/** Words that repeat the brand at the start of a description ("VOLKSWAGEN VENTO", "BD BYD DOLPHIN"). */
const BRAND_WORDS: Readonly<Record<string, readonly string[]>> = {
  VW: ['VW', 'VOLKSWAGEN'],
  VOLKSWAGEN: ['VW', 'VOLKSWAGEN'],
  'VW GOLF': ['VW', 'VOLKSWAGEN'],
  CHEVROLET: ['CHEVROLET', 'GM'],
  GM: ['GM', 'CHEVROLET'],
  BYD: ['BYD', 'BD'],
  CF: ['CF', 'MOTO'],
  MV: ['MV', 'AGUSTA'],
  CRYSLER: ['CRYSLER', 'CHRYSLER'],
  'MERCEDES BENZ': ['MERCEDES', 'BENZ'],
};

/** Values seen in the brand column that are not a brand. */
const NOT_A_BRAND = new Set(['ANTIGUO', 'LEGALIZADO', 'LEGALIZADA']);

/** Leading words that are not the model ("NUEVO GOLF", "NVO. IBIZA"). */
const NOISE = new Set(['NUEVO', 'NUEVA', 'NVO.', 'NVA.', 'NEW']);

/** First words of descriptions that name no model. */
const NOT_A_MODEL = new Set([
  'RESPONSABILIDAD',
  'SEDAN',
  'LEGALIZADO',
  'LEGALIZADA',
  'PRODUCCION',
  'ANTIGUO',
  'ELEGANCE',
]);

/** Models of two words whose first word alone says little ("GRAND CHEROKEE", "V DRIVE", "T CROSS"). */
const TWO_WORD_MODELS = new Set(['GRAND', 'V', 'T', 'F', 'CLASE', 'SERIE', 'MODEL', 'MARK']);

/** "jetta" → "Jetta"; short or numbered parts stay in capitals ("CR-V", "CX-5", "RAV4"). */
function displayWord(word: string): string {
  return word
    .split('-')
    .map((part) =>
      part.length <= 2 || /\d/.test(part)
        ? part
        : part.charAt(0) + part.slice(1).toLowerCase(),
    )
    .join('-');
}

function brandOf(raw: string | null): string | null {
  const brand = (raw ?? '').trim().toUpperCase().replace(/\s+/g, ' ');
  if (brand === '' || NOT_A_BRAND.has(brand)) return null;
  return brand;
}

function modelOf(description: string | null, brand: string | null): string | null {
  const brandWords = new Set(
    brand === null ? [] : (BRAND_WORDS[brand] ?? brand.split(' ')),
  );
  const words = (description ?? '')
    .trim()
    .toUpperCase()
    .replace(/^\(\w\)/, '')
    .split(/\s+/)
    .filter((word) => word !== '');
  let start = 0;
  while (start < words.length && (brandWords.has(words[start] ?? '') || NOISE.has(words[start] ?? '')))
    start += 1;
  const first = words[start];
  if (first === undefined || NOT_A_MODEL.has(first) || first.includes('.')) return null;
  const second = words[start + 1];
  const model = TWO_WORD_MODELS.has(first) && second !== undefined ? [first, second] : [first];
  // The second word of "CLASE CLS" or "MARK LT" is a trim code: it stays in capitals.
  return model.map((word, i) => (i > 0 && word.length <= 3 ? word : displayWord(word))).join(' ');
}

/** "VW Jetta", "Nissan Versa", "Mazda CX-5"; null when the model is not clear. */
export function vehicleModelLabel(v: Pick<VehicleView, 'brand' | 'description'>): string | null {
  const brand = brandOf(v.brand);
  const model = modelOf(v.description, brand);
  if (model === null) return null;
  if (brand === null) return model;
  return `${BRAND_DISPLAY[brand] ?? brand.split(' ').map(displayWord).join(' ')} ${model}`;
}
