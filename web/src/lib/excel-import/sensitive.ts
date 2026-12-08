// Card data never leaves the Excel: number, its expiry and CVV are replaced, the rest of the note stays.
// Network prefixes and lengths mirror packages/extraction/src/domain/sensitive-data.ts so carrier
// policy numbers (e.g. 14-digit GNP policies that pass Luhn) are never mistaken for payment cards.

// Contiguous 13-19 digits, or the printed groupings 4-4-4-(1..7) and Amex 4-6-5. A looser pattern would
// swallow the expiry written after the number and then fail the Luhn check.
const CARD =
  /(?<!\d)(?:\d{13,19}|\d{4}(?:[ -]\d{4}){2}[ -]\d{1,7}|\d{4}[ -]\d{6}[ -]\d{5})(?!\d)/gu;
const EXPIRY_AFTER_CARD = /(\[tarjeta eliminada\])\s*(?:VIG(?:ENCIA)?\.?\s*)?\d{2}\/\d{2}(?!\/)/giu;
const CVV = /\b(?:CVV|CVC|NIP)\b(?:\s*[:#]?\s*\d{3,4})?(?:\s+DIGITAL)?/giu;

interface CardNetwork {
  readonly prefixes: readonly (readonly [string, string])[];
  readonly lengths: readonly number[];
}

const SIXTEEN_TO_NINETEEN = [16, 17, 18, 19];

// Shorter 14-digit legacy ranges (Diners/Maestro) are omitted to avoid false positives on 14-digit
// carrier policy numbers that pass Luhn; uncatalogued cards (Carnet) use CARD_WORD_BEFORE (15-19).
const CARD_NETWORKS: readonly CardNetwork[] = [
  { prefixes: [['4', '4']], lengths: [13, 16, 19] }, // Visa
  {
    prefixes: [
      ['51', '55'],
      ['2221', '2720'],
    ],
    lengths: [16],
  }, // Mastercard (includes 16-digit co-branded Diners Club US/CA 54-55)
  {
    prefixes: [
      ['34', '34'],
      ['37', '37'],
    ],
    lengths: [15],
  }, // American Express
  {
    prefixes: [
      ['6011', '6011'],
      ['644', '649'],
      ['65', '65'],
    ],
    lengths: SIXTEEN_TO_NINETEEN,
  }, // Discover
  {
    prefixes: [
      ['300', '305'],
      ['3095', '3095'],
      ['36', '36'],
      ['38', '39'],
    ],
    lengths: SIXTEEN_TO_NINETEEN,
  }, // Diners Club International (16-19 digits)
  { prefixes: [['62', '62']], lengths: SIXTEEN_TO_NINETEEN }, // UnionPay
  { prefixes: [['3528', '3589']], lengths: SIXTEEN_TO_NINETEEN }, // JCB
  {
    prefixes: [
      ['5018', '5018'],
      ['5020', '5020'],
      ['5038', '5038'],
      ['5893', '5893'],
      ['6304', '6304'],
      ['6759', '6759'],
      ['6761', '6763'],
    ],
    lengths: SIXTEEN_TO_NINETEEN,
  }, // Maestro
];

const CARD_WORD_BEFORE = /(tarjeta|d[eé]bito|cr[eé]dito|carnet)[^\d]{0,30}$/iu;
const KEYWORD_LENGTHS = [15, 16, 17, 18, 19];

function luhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

const inRange = (digits: string, [low, high]: readonly [string, string]): boolean => {
  const lead = digits.slice(0, low.length);
  return lead >= low && lead <= high;
};

const ofNetwork = (digits: string): boolean =>
  CARD_NETWORKS.some(
    (network) =>
      network.lengths.includes(digits.length) &&
      network.prefixes.some((range) => inRange(digits, range)),
  );

function isPaymentCard(digits: string, prefixBefore: string): boolean {
  if (!luhn(digits)) return false;
  return (
    ofNetwork(digits) ||
    (KEYWORD_LENGTHS.includes(digits.length) && CARD_WORD_BEFORE.test(prefixBefore))
  );
}

/** Returns the text with payment card numbers (known network or labelled, Luhn-valid), their expiry and CVV removed. */
export function redactCard(text: string): { text: string; redacted: boolean } {
  const card = text.replace(CARD, (match, offset: number) => {
    const digits = match.replace(/\D/gu, '');
    return isPaymentCard(digits, text.slice(0, offset)) ? '[tarjeta eliminada]' : match;
  });
  const expiry =
    card === text ? card : card.replace(EXPIRY_AFTER_CARD, '$1 [vencimiento eliminado]');
  const out = expiry.replace(CVV, '[CVV eliminado]');
  return { text: out, redacted: out !== text };
}
