import { z } from 'zod';
import { conditionSchema } from './condition.ts';
import { fieldNameSchema, questionIdSchema } from './ids.ts';
import { roleSchema } from './vocabulary.ts';

/** AUTO-01: common collection belongs to the insured asset, independently of carrier profiles. */
export const autoIntakeSchema = z.strictObject({
  branch: z.literal('AUTO'),
  version: z.literal(1),
  fields: z
    .array(
      z.strictObject({
        field: fieldNameSchema,
        type: z.enum(['text', 'date', 'email', 'postal_code', 'identifier']),
        prompt: z.string().trim().min(1),
      }),
    )
    .readonly(),
  requirements: z
    .array(
      z.strictObject({
        question: questionIdSchema,
        field: fieldNameSchema,
        subject: z.discriminatedUnion('kind', [
          z.strictObject({ kind: z.literal('request') }),
          z.strictObject({ kind: z.literal('vehicle') }),
          z.strictObject({ kind: z.literal('role'), role: roleSchema }),
        ]),
        required: z.boolean(),
        when: conditionSchema.optional(),
      }),
    )
    .readonly(),
});
export type AutoIntake = z.infer<typeof autoIntakeSchema>;
