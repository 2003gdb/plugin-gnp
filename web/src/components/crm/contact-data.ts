// contact.data is free-form JSON in the database. The CRM shows and edits only its text fields.
import { z } from 'zod';
import type { ContactData } from '@/types';

const JsonObject = z.record(z.string(), z.unknown());

/** Text fields of a stored contact.data value; anything that is not an object gives no fields. */
export function toContactData(value: unknown): ContactData {
  const parsed = JsonObject.safeParse(value);
  if (!parsed.success) return {};
  const data: ContactData = {};
  for (const [key, item] of Object.entries(parsed.data)) {
    if (typeof item === 'string') data[key] = item;
  }
  return data;
}
