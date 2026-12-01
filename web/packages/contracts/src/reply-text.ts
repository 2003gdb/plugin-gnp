// What the output validator (rule `output` of the spec; apps/server, reply/validate.ts) recognizes in
// a text without any data of the conversation. The validator imports these, and the contract uses
// them to refuse the label of a proposal option that would stop E07 (ADR 0017): one source, so a label
// the portal can register is a label the bot can send.
//
// The global patterns are read with matchAll or search, which do not keep lastIndex between calls.

/** A `{…}` left (template_policy, R31). */
export const placeholderPattern = /[{}]/u;

/** «INSTRUCCIÓN — NO ENVIAR», a TEXTO or PLANTILLA label or an instruction in brackets (R31). */
export const internalInstructionPattern =
  /INSTRUCCI[OÓ]N|NO ENVIAR|\bPLANTILLA\b|^\s*TEXTO\b|\[[^\]]*\]/u;

/**
 * An amount (R17): «$» with digits; digits with a currency word (pesos, MXN, USD, dólares, dlls, dls,
 * EUR, euros), optionally with a scale before it («mil», «millones de», «mil millones de»); a euro or
 * pound sign before or after the digits; or «mil pesos». Any currency counts, not only the peso: the
 * API and the database only take MXN, so a text in dollars or euros names an amount that the validator
 * refuses against an offer in pesos, and a label that the contract refuses.
 */
export const amountPattern =
  /\$\s?\d[\d,.]*|\b\d[\d,.]*\s?(?:(?:mil\s+)?mill(?:o|ó)n(?:es)?\s+(?:de\s+)?|mil\s+)?(?:pesos|mxn|usd|d[oó]lares|dlls?|dls|eur|euros?)\b|[€£]\s?\d[\d,.]*|\b\d[\d,.]*\s?[€£]|\bmil pesos\b/giu;

export const emailPattern = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gu;

/** Seven or more digits, maybe split by spaces or hyphens: a phone, a policy, a VIN in part. */
export const longNumberPattern = /\d(?:[ -]?\d){6,}/gu;

/** A CURP, an RFC, a plate-like or a VIN-like id: letters and digits mixed, eight or more. */
export const idPattern = /\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{8,}\b/gu;

/** A number of minutes, hours, days, messages or questions (R40). */
export const timePattern =
  /\b(?:\d+|un|una|dos|tres|cuatro|cinco|diez|quince|veinte|treinta)\s+(?:minutos?|horas?|d[ií]as?|mensajes?|preguntas?)\b/iu;

/** Lower case, without accents: «Está» and «esta» match. */
export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/** Whether a text says one of the phrases of output.forbidden_promises of the spec. */
export function holdsForbiddenPromise(text: string, phrases: readonly string[]): boolean {
  const folded = foldText(text);
  return phrases.some((phrase) => folded.includes(foldText(phrase)));
}
