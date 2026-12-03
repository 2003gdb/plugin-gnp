// Contact-directory metadata. Facts, policies, stages and controls use engine actions.
import { z } from 'zod';
import type { Database } from '@/types/database';

type ContactUpdate = Pick<
  Database['public']['Tables']['contacts']['Update'],
  'name' | 'client_type' | 'lines'
>;

const expectedUpdatedAt = z.iso.datetime({ offset: true }).max(64);

export const fieldSchema = z.discriminatedUnion('field', [
  z.strictObject({ field: z.literal('name'), value: z.string().trim().max(80), expectedUpdatedAt }),
  z.strictObject({
    field: z.literal('clientType'),
    value: z.enum(['prospecto', 'cliente', 'antiguo_cliente']),
    expectedUpdatedAt,
  }),
  z.strictObject({
    field: z.literal('lines'),
    value: z
      .array(z.enum(['autos', 'vida', 'gastos_medicos', 'hogar', 'danos', 'otro']))
      .max(6)
      .transform((lines) => [...new Set(lines)]),
    expectedUpdatedAt,
  }),
]);
export type FieldInput = z.input<typeof fieldSchema>;
export type ClientField = FieldInput['field'];
export type CheckedContactField = z.output<typeof fieldSchema>;

/** Only administrative metadata, never a fact, role, stage, policy or assistant setting. */
export function fieldPatch(field: CheckedContactField): ContactUpdate {
  switch (field.field) {
    case 'name':
      return { name: field.value };
    case 'clientType':
      return { client_type: field.value };
    case 'lines':
      return { lines: field.value };
  }
}
