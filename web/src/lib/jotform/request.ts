// What a Jotform AI Agent sends with its "Send API Request" tool: one customer message for one of
// our agents. Jotform puts the key-value pairs of the tool in the body; we accept JSON or a form.
import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

const MAX_TEXT = 2000;
const MAX_ID = 64;

const text = z.string().trim();

const messageSchema = z.object({
  /** Slug of the portal agent this Jotform agent answers for. */
  agent: text.regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  /** Who is writing: the customer's phone, or any id that stays the same during the conversation. */
  from: text.min(1).max(MAX_ID),
  text: text.min(1).max(MAX_TEXT),
  name: text.max(120).optional(),
});

export type JotformMessage = z.infer<typeof messageSchema>;

/** Reads the fields from a JSON object or a form body. Returns null when one is missing or malformed. */
export function parseJotformMessage(
  contentType: string | null,
  raw: string,
): JotformMessage | null {
  const result = messageSchema.safeParse(readFields(contentType, raw));
  if (!result.success) return null;
  const { name, ...message } = result.data;
  return name === undefined || name === '' ? message : { ...message, name };
}

function readFields(contentType: string | null, raw: string): unknown {
  if (contentType?.includes('application/x-www-form-urlencoded') === true) {
    return Object.fromEntries(new URLSearchParams(raw));
  }
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** The customer id stored on the contact. A phone keeps only its digits, as WhatsApp sends it. */
export function customerId(from: string): string {
  const digits = from.replace(/[\s()+-]/g, '');
  return /^\d{8,15}$/.test(digits) ? digits : from;
}

/** Compares the key Jotform sent with ours without leaking where they differ. */
export function isValidKey(given: string | null, expected: string): boolean {
  if (given === null || given === '' || expected === '') return false;
  const a = Buffer.from(given, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}
