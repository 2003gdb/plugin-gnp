// Reads loose JSON from Kapso (webhooks, error bodies) without trusting its shape. Pure: no I/O.
import { z } from 'zod';

const recordSchema = z.record(z.string(), z.unknown());

/** The value as a plain JSON object, or undefined for anything else (arrays, null, text, numbers). */
export function toRecord(value: unknown): Record<string, unknown> | undefined {
  const parsed = recordSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

/** Trimmed text, or undefined when the value is not text or only blanks. */
export function toText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

/** The value when it is a list, else an empty list. */
export function toList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
