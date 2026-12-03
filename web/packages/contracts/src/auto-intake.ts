import {
  fieldNameSchema,
  questionIdSchema,
  roleSchema,
  specHashSchema,
} from '@insurance-agent-platform/spec';
import { z } from 'zod';
import { countSchema, instantSchema, uuidSchema } from './shared.ts';
import { subjectKindSchema } from './views.ts';

/** Read-only common preparation, assessed by the engine; no fact values or carrier approval. */
export const autoIntakeAssessmentSchema = z.strictObject({
  tenant_id: uuidSchema,
  conversation_id: uuidSchema,
  spec_hash: specHashSchema,
  last_turn: countSchema,
  updated_at: instantSchema,
  branch: z.literal('AUTO'),
  version: z.literal(1),
  state: z.enum(['DATA_PENDING', 'HUMAN_REVIEW', 'READY_FOR_REVIEW']),
  fields: z
    .array(
      z.strictObject({
        question: questionIdSchema,
        field: fieldNameSchema,
        subject_id: uuidSchema.nullable(),
        subject_kind: subjectKindSchema.nullable(),
        role: roleSchema.nullable(),
        required: z.boolean(),
        reason: z.enum([
          'missing_value',
          'missing_subject',
          'unknown',
          'refused',
          'not_applicable',
          'conflict',
          'pending_human',
          'invalid_value',
        ]),
      }),
    )
    .readonly(),
  questions: z.array(questionIdSchema).readonly(),
});
export type AutoIntakeAssessment = z.infer<typeof autoIntakeAssessmentSchema>;
