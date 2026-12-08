// The client's phone as the agent types it: a country code (+52 by default, editable) and the number.
// Stored as E.164 (+ and 8–15 digits) so it matches phoneKey and the bot's 52/521 lookup later.

export const DEFAULT_COUNTRY_CODE = '52';

export type PhoneResult = { ok: true; e164: string } | { ok: false; error: string };

const digits = (text: string): string => text.replace(/\D/gu, '');

/** Mexico: people still write the old mobile 1, 044/045, or the country code again, before the 10 digits. */
function mexican(national: string): string {
  if (national.length === 13 && /^(?:521|04[45])/u.test(national)) return national.slice(3);
  if (national.length === 12 && national.startsWith('52')) return national.slice(2);
  if (national.length === 11 && national.startsWith('1')) return national.slice(1);
  return national;
}

/** A number typed with "+" or "00" already carries its own country code: the lada field is ignored. */
function ownCode(number: string): string | undefined {
  const typed = number.trim();
  if (typed.startsWith('+')) return digits(typed);
  return typed.startsWith('00') ? digits(typed).slice(2) : undefined;
}

/** Country code and number together, as digits. */
function fromDigits(all: string): PhoneResult {
  if (all.startsWith('52')) {
    const national = mexican(all.slice(2));
    if (national.length !== 10) return { ok: false, error: 'En México son 10 dígitos.' };
    return { ok: true, e164: `+52${national}` };
  }
  if (all.length < 8 || all.length > 15) return { ok: false, error: 'Revisa el número.' };
  return { ok: true, e164: `+${all}` };
}

export function toE164(countryCode: string, number: string): PhoneResult {
  if (digits(number) === '') return { ok: false, error: 'Escribe el teléfono del cliente.' };
  const own = ownCode(number);
  if (own !== undefined) return fromDigits(own);
  const code = digits(countryCode);
  if (code === '' || code.length > 3) return { ok: false, error: 'Revisa la lada del país.' };
  return fromDigits(code + digits(number));
}
