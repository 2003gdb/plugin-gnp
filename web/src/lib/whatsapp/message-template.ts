import { z } from 'zod';
import { TEMPLATE_CASE_KEYS, TEMPLATE_CASES, type TemplateCase } from './template-cases';

export const WHATSAPP_TEMPLATE_MAX_LENGTH = 1000;
export const WHATSAPP_TEMPLATE_NAME_MAX_LENGTH = 60;
export const WHATSAPP_TEMPLATE_LIMIT = 30;

const templateReason = z.enum(TEMPLATE_CASE_KEYS);
export type TemplateReason = TemplateCase;

export const whatsappTemplatesSchema = z
  .array(
    z.object({
      id: z.uuid(),
      name: z.string().max(WHATSAPP_TEMPLATE_NAME_MAX_LENGTH),
      message: z.string().max(WHATSAPP_TEMPLATE_MAX_LENGTH),
      reason: templateReason.nullable(),
    }),
  )
  .max(WHATSAPP_TEMPLATE_LIMIT)
  .refine((templates) => {
    const assigned = templates.flatMap(({ reason }) => (reason === null ? [] : [reason]));
    return (
      new Set(assigned).size === assigned.length &&
      new Set(templates.map(({ id }) => id)).size === templates.length
    );
  });

export type WhatsAppTemplate = z.infer<typeof whatsappTemplatesSchema>[number];

export function readWhatsAppTemplates(value: unknown): WhatsAppTemplate[] {
  const parsed = whatsappTemplatesSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
}

export const TEMPLATE_VARIABLES = [
  {
    key: 'nombre',
    label: 'Nombre',
    description: 'Solo el primer nombre del cliente',
    example: 'Ana',
  },
  {
    key: 'cliente',
    label: 'Nombre completo',
    description: 'Nombre y apellidos del cliente',
    example: 'Ana García López',
  },
  {
    key: 'poliza',
    label: 'Póliza',
    description: 'Aseguradora, ramo y número',
    example: 'GNP · Autos · POL-1842',
  },
  {
    key: 'numero_poliza',
    label: 'Número de póliza',
    description: 'Solo el número de la póliza',
    example: 'POL-1842',
  },
  {
    key: 'auto',
    label: 'Auto',
    description: 'Marca, submarca y año del auto',
    example: 'Nissan Versa 2021',
  },
] as const;

export type TemplateVariable = (typeof TEMPLATE_VARIABLES)[number]['key'];
const variablePattern = new RegExp(
  `\\{\\{(${TEMPLATE_VARIABLES.map(({ key }) => key).join('|')})\\}\\}`,
  'g',
);

export function renderWhatsAppTemplate(template: string, values: Record<TemplateVariable, string>): string {
  return template.replace(variablePattern, (_, key: TemplateVariable) => values[key]).trim();
}

/**
 * One template per case, in the order of TEMPLATE_CASES, named after it. A case the agent never
 * saved shows its starting message, the same one that is sent. Templates without a case are not
 * shown.
 */
export function templateSlots(
  saved: readonly WhatsAppTemplate[],
  newId: () => string = () => crypto.randomUUID(),
): WhatsAppTemplate[] {
  return TEMPLATE_CASES.map(({ key, label, message }) => {
    const existing = saved.find((template) => template.reason === key);
    return existing === undefined
      ? { id: newId(), name: label, message, reason: key }
      : { ...existing, name: label };
  });
}

/** The message a case sends: its own, or General when the agent left it empty. */
export function templateMessageFor(saved: readonly WhatsAppTemplate[], reason: TemplateCase): string {
  const message = (key: TemplateCase): string =>
    saved.find((template) => template.reason === key)?.message ??
    TEMPLATE_CASES.find((item) => item.key === key)?.message ??
    '';
  const own = message(reason);
  return own.trim() === '' ? message('general') : own;
}

/** A `https://wa.me/...` link that opens the chat with the case's message, or null without a number. */
export function whatsAppLink({
  digits,
  saved,
  reason,
  values,
}: {
  digits: string | null;
  saved: readonly WhatsAppTemplate[];
  reason: TemplateCase;
  values: Record<TemplateVariable, string>;
}): string | null {
  if (digits === null || digits === '') return null;
  const text = renderWhatsAppTemplate(templateMessageFor(saved, reason), values);
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
