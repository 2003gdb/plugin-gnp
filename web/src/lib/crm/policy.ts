// The client's type, insurance lines and policy, as the agent edits them on the client's page.
// Checked in the server action; limits match the database checks.
import { z } from 'zod';

const POLICY_NUMBER_MAX = 60;
const COVERAGE_MAX = 500;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** "" (an empty date input) means no date. */
const optionalDate = z
  .string()
  .trim()
  .refine((v) => v === '' || (ISO_DATE.test(v) && !Number.isNaN(Date.parse(v))), 'Fecha no válida.')
  .transform((v) => (v === '' ? null : v));

/** "" means nothing written. */
const optionalText = (max: number, tooLong: string) =>
  z
    .string()
    .trim()
    .max(max, tooLong)
    .transform((v) => (v === '' ? null : v));

export const policySchema = z.object({
  clientType: z.enum(['prospecto', 'cliente', 'antiguo_cliente'], 'Tipo de cliente no válido.'),
  lines: z
    .array(z.enum(['autos', 'vida', 'gastos_medicos', 'hogar', 'danos', 'otro'], 'Ramo no válido.'))
    .transform((lines) => [...new Set(lines)]),
  nextContactOn: optionalDate,
  policyNumber: optionalText(POLICY_NUMBER_MAX, 'El número de póliza es muy largo.'),
  policyStartOn: optionalDate,
  coverage: optionalText(COVERAGE_MAX, `Coberturas: máximo ${String(COVERAGE_MAX)} letras.`),
});

export type PolicyInput = z.input<typeof policySchema>;
export type Policy = z.output<typeof policySchema>;
