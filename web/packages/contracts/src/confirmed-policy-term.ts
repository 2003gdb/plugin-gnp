import { z } from 'zod';
import { calendarDateSchema, uuidSchema } from './shared.ts';

/** Confirmed issued dates and provenance token for one explicitly selected policy. */
export const confirmedPolicyTermSchema = z.strictObject({
  policy_id: uuidSchema,
  issued_on: calendarDateSchema,
  start_on: calendarDateSchema,
  end_on: calendarDateSchema,
  confirmation_id: uuidSchema,
});

export type ConfirmedPolicyTerm = z.infer<typeof confirmedPolicyTermSchema>;
