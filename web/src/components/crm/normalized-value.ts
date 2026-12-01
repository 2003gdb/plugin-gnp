import { z } from 'zod';

const normalizedSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('text'), text: z.string() }),
  z.object({ kind: z.literal('none') }),
  z.object({
    kind: z.literal('postal_location'),
    locality: z.string(),
    postalCode: z.discriminatedUnion('absent', [
      z.object({ absent: z.literal('UNKNOWN'), askedAgain: z.boolean() }),
      z.object({ absent: z.literal('REFUSED') }),
    ]),
  }),
]);

/** Read only the documented JSON shapes; future shapes stay explicit, never guessed from a quote. */
export function normalizedValueText(value: unknown): string {
  const normalized = normalizedSchema.safeParse(value);
  if (!normalized.success) return 'Valor estructurado no compatible con esta vista';
  const data = normalized.data;
  if (data.kind === 'text') return data.text;
  if (data.kind === 'none') return 'Ninguno declarado';
  return `${data.locality} · Código postal: ${data.postalCode.absent === 'UNKNOWN' ? 'no sabe' : 'prefirió no responder'}`;
}
