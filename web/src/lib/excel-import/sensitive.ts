// Card data never leaves the Excel: number, its expiry and CVV are replaced, the rest of the note stays.
// A minimal version of the backend's detector (packages/extraction/src/domain/sensitive-data.ts).

// Contiguous 13-19 digits, or the printed groupings 4-4-4-(1..7) and Amex 4-6-5. A looser pattern would
// swallow the expiry written after the number and then fail the Luhn check.
const CARD =
  /(?<!\d)(?:\d{13,19}|\d{4}(?:[ -]\d{4}){2}[ -]\d{1,7}|\d{4}[ -]\d{6}[ -]\d{5})(?!\d)/gu;
const EXPIRY_AFTER_CARD = /(\[tarjeta eliminada\])\s*(?:VIG(?:ENCIA)?\.?\s*)?\d{2}\/\d{2}(?!\/)/giu;
const CVV = /\b(?:CVV|CVC|NIP)\b(?:\s*[:#]?\s*\d{3,4})?(?:\s+DIGITAL)?/giu;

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

/** Returns the text with card numbers (Luhn-valid, 13-19 digits), their expiry and CVV removed. */
export function redactCard(text: string): { text: string; redacted: boolean } {
  const card = text.replace(CARD, (match) =>
    luhn(match.replace(/\D/gu, '')) ? '[tarjeta eliminada]' : match,
  );
  const expiry =
    card === text ? card : card.replace(EXPIRY_AFTER_CARD, '$1 [vencimiento eliminado]');
  const out = expiry.replace(CVV, '[CVV eliminado]');
  return { text: out, redacted: out !== text };
}
