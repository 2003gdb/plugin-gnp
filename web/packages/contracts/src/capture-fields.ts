// CRM-01 / CAP-01: catalog metadata for a controlled capture form, without customer facts or values.
import { fieldCaptureFieldSchema, specHashSchema } from '@insurance-agent-platform/spec';
import { z } from 'zod';

export const captureFieldsSchema = z.strictObject({
  spec_hash: specHashSchema,
  fields: z.array(fieldCaptureFieldSchema).min(1).readonly(),
});
export type CaptureFields = z.infer<typeof captureFieldsSchema>;

export { fieldCaptureFieldSchema } from '@insurance-agent-platform/spec';
export type { FieldCaptureField } from '@insurance-agent-platform/spec';
