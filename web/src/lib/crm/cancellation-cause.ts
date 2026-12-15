// Plain-Spanish label for the cause a carrier gives when it cancels a whole policy.
// Known Quálitas codes get a fixed sentence; anything else shows the carrier's own text.
const KNOWN_CAUSES: Readonly<Record<string, string>> = {
  'CANC.AFP': 'Cancelada por falta de pago',
  'CXFP.INI': 'Cancelada por falta de pago',
  'C.TXSUST': 'Cancelada por sustitución de póliza',
  CSA: 'Cancelada a solicitud del asegurado',
};

function sentenceCase(text: string): string {
  const lower = text.trim().toLowerCase();
  return lower === '' ? '' : `${lower.charAt(0).toUpperCase()}${lower.slice(1)}`;
}

export function causeLabel(code: string | null, text: string | null): string | null {
  const known = code === null ? undefined : KNOWN_CAUSES[code.trim().toUpperCase()];
  if (known !== undefined) return known;
  const fromText = text === null ? '' : sentenceCase(text);
  if (fromText !== '') return fromText;
  const fromCode = code === null ? '' : code.trim();
  return fromCode === '' ? null : fromCode;
}

/** Our cause for a carrier's label (Quálitas codes), so César confirms it with one click. */
export function suggestedCancelCause(label: string | null | undefined): string | null {
  const text = (label ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  if (text.includes('falta de pago')) return 'falta_pago';
  if (text.includes('sustitucion')) return 'sustitucion';
  if (text.includes('solicitud')) return 'a_peticion';
  return null;
}
