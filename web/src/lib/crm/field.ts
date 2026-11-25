// One field of a client, as the client panel autosaves it: what the browser sends and the column it
// writes. Limits match the database checks.
import { z } from 'zod';
import type { Database } from '@/types/database';

type ContactUpdate = Database['public']['Tables']['contacts']['Update'];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** "" (an empty date input) means no date. */
const optionalDate = z
  .string()
  .trim()
  .refine((v) => v === '' || (ISO_DATE.test(v) && !Number.isNaN(Date.parse(v))), 'Fecha no válida.')
  .transform((v) => (v === '' ? null : v));

/** "" means nothing written. */
function optionalText(max: number, tooLong: string): z.ZodType<string | null, string> {
  return z
    .string()
    .trim()
    .max(max, tooLong)
    .transform((v) => (v === '' ? null : v));
}

/** An uppercase code with no spaces, checked against `pattern`; "" means none. */
function optionalCode(pattern: RegExp, message: string): z.ZodType<string | null, string> {
  return z
    .string()
    .transform((v) => v.replace(/\s+/g, '').toUpperCase())
    .refine((v) => v === '' || pattern.test(v), message)
    .transform((v) => (v === '' ? null : v));
}

// RFC: 3 letters (company) or 4 (person), birth or founding date, 3 characters of homoclave.
const RFC = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;
// VIN: 17 characters; I, O and Q are never used.
const VIN = /^[A-HJ-NPR-Z0-9]{17}$/;
const PLATES = /^[A-Z0-9-]{5,10}$/;

export const fieldSchema = z.discriminatedUnion('field', [
  z.object({ field: z.literal('rfc'), value: optionalCode(RFC, 'Revisa el RFC: 12 o 13 caracteres.') }),
  z.object({
    field: z.literal('vin'),
    value: optionalCode(VIN, 'El número de serie tiene 17 caracteres, sin I, O ni Q.'),
  }),
  z.object({ field: z.literal('plates'), value: optionalCode(PLATES, 'Revisa las placas.') }),
  z.object({
    field: z.literal('name'),
    value: z.string().trim().max(80, 'El nombre es muy largo.'),
  }),
  z.object({
    field: z.literal('stage'),
    value: z.enum(['nuevo', 'en_proceso', 'listo', 'cotizado', 'cerrado'], 'Etapa no válida.'),
  }),
  z.object({
    field: z.literal('clientType'),
    value: z.enum(['prospecto', 'cliente', 'antiguo_cliente'], 'Tipo de cliente no válido.'),
  }),
  z.object({
    field: z.literal('lines'),
    value: z
      .array(z.enum(['autos', 'vida', 'gastos_medicos', 'hogar', 'danos', 'otro'], 'Ramo no válido.'))
      .transform((lines) => [...new Set(lines)]),
  }),
  z.object({ field: z.literal('botPaused'), value: z.boolean('Valor no válido.') }),
  z.object({ field: z.literal('nextContactOn'), value: optionalDate }),
  z.object({ field: z.literal('policyStartOn'), value: optionalDate }),
  z.object({
    field: z.literal('policyNumber'),
    value: optionalText(60, 'El número de póliza es muy largo.'),
  }),
  z.object({
    field: z.literal('coverage'),
    value: optionalText(500, 'Coberturas: máximo 500 letras.'),
  }),
]);

export type FieldInput = z.input<typeof fieldSchema>;
export type ClientField = FieldInput['field'];
type Field = z.output<typeof fieldSchema>;

/** The column update for one checked field. */
export function fieldPatch(f: Field): ContactUpdate {
  switch (f.field) {
    case 'name':
      return { name: f.value };
    case 'rfc':
      return { rfc: f.value };
    case 'vin':
      return { vin: f.value };
    case 'plates':
      return { plates: f.value };
    case 'stage':
      return { stage: f.value };
    case 'clientType':
      return { client_type: f.value };
    case 'lines':
      return { lines: f.value };
    case 'botPaused':
      return { bot_paused: f.value };
    case 'nextContactOn':
      return { next_contact_on: f.value };
    case 'policyStartOn':
      return { policy_start_on: f.value };
    case 'policyNumber':
      return { policy_number: f.value };
    case 'coverage':
      return { coverage: f.value };
  }
}
