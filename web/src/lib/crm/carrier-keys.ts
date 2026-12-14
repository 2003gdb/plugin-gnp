// Matching keys shared by every carrier. Same semantics as the SQL functions
// `public.insurer_key` and `public.policy_number_key` (migration 20261213120000), so the portal
// and the database link observations to policies the same way. Pure, browser-safe.

const ACCENTED = 'áéíóúüñàèìòùâêîôû';
const PLAIN = 'aeiouunaeiouaeiou';

/** Lowercase, no accents (same table as SQL `translate`), spaces collapsed and trimmed. */
export function insurerKey(name: string | null | undefined): string {
  if (name === null || name === undefined) return '';
  const lower = name.toLowerCase();
  let out = '';
  for (const ch of lower) {
    const at = ACCENTED.indexOf(ch);
    out += at === -1 ? ch : (PLAIN[at] ?? ch);
  }
  return out.replace(/\s+/g, ' ').trim();
}

/** Digits only: strip leading zeros (`'0'` if nothing is left). Anything else: trimmed as is. */
export function policyNumberKey(number: string | null | undefined): string {
  if (number === null || number === undefined) return '';
  const trimmed = number.trim();
  if (!/^[0-9]+$/.test(trimmed)) return trimmed;
  const stripped = trimmed.replace(/^0+/, '');
  return stripped === '' ? '0' : stripped;
}

/** One key per (insurer, policy). `''` when the policy number is empty. */
export function carrierPolicyKey(
  insurer: string | null | undefined,
  policyNumber: string | null | undefined,
): string {
  const number = policyNumberKey(policyNumber);
  return number === '' ? '' : `${insurerKey(insurer)}|${number}`;
}
