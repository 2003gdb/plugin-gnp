// AUTO-01: an opt-in catalog extends the existing form without changing its deployed legacy wire.
import { fieldCaptureFieldSchema } from '@insurance-agent-platform/spec';
import { z } from 'zod';
import { captureFieldsSchema } from './capture-fields.ts';

export const captureCatalogFieldSchema = fieldCaptureFieldSchema.extend({
  subject: z.enum(['request', 'person', 'vehicle']),
  type: z.union([
    fieldCaptureFieldSchema.shape.type,
    z.strictObject({ kind: z.enum(['date', 'email', 'postal_code', 'identifier']) }),
  ]),
});
export type CaptureCatalogField = z.infer<typeof captureCatalogFieldSchema>;

export const autoCommonCaptureFieldsSchema = z.strictObject({
  spec_hash: captureFieldsSchema.shape.spec_hash,
  catalog_version: z.literal('auto-common/1'),
  fields: z.array(captureCatalogFieldSchema).min(1).readonly(),
});

/** A newer portal can still read a backend that has not published the common catalog yet. */
export const captureCatalogSchema = z.union([autoCommonCaptureFieldsSchema, captureFieldsSchema]);
export type CaptureCatalog = z.infer<typeof captureCatalogSchema>;
