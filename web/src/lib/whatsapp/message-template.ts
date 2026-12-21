import { z } from 'zod';

export const WHATSAPP_TEMPLATE_MAX_LENGTH = 1000;
export const WHATSAPP_TEMPLATE_NAME_MAX_LENGTH = 60;
export const WHATSAPP_TEMPLATE_LIMIT = 30;

export const TEMPLATE_REASONS = [
  ['general', 'General'],
  ['renovacion', 'Renovación'],
  ['cobranza', 'Cobranza'],
  ['rechazo', 'Cobro rechazado'],
  ['cancelacion', 'Cancelación'],
] as const;

const templateReason = z.enum(TEMPLATE_REASONS.map(([reason]) => reason));
export type TemplateReason = z.infer<typeof templateReason>;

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
] as const;

type Variable = (typeof TEMPLATE_VARIABLES)[number]['key'];
const variablePattern = new RegExp(
  `\\{\\{(${TEMPLATE_VARIABLES.map(({ key }) => key).join('|')})\\}\\}`,
  'g',
);

export function renderWhatsAppTemplate(template: string, values: Record<Variable, string>): string {
  return template.replace(variablePattern, (_, key: Variable) => values[key]).trim();
}

export function selectWhatsAppTemplate(
  templates: readonly WhatsAppTemplate[],
  reason: string,
): string | undefined {
  const available = templates.filter(({ message }) => message.trim() !== '');
  return (
    available.find((template) => template.reason === reason) ??
    available.find((template) => template.reason === 'general')
  )?.message;
}

/** The order of the template tabs in Ajustes: the Por atender cases first, General last. */
const SLOT_ORDER: readonly TemplateReason[] = [
  'cobranza',
  'rechazo',
  'renovacion',
  'cancelacion',
  'general',
];

/**
 * One template per Por atender case, named after it. A saved template keeps its id and message;
 * a case without one starts empty (Por atender then uses General). Templates without a case are
 * not shown.
 */
export function templateSlots(
  saved: readonly WhatsAppTemplate[],
  newId: () => string = () => crypto.randomUUID(),
): WhatsAppTemplate[] {
  return SLOT_ORDER.map((reason) => {
    const name = TEMPLATE_REASONS.find(([value]) => value === reason)?.[1] ?? reason;
    const existing = saved.find((template) => template.reason === reason);
    return existing === undefined
      ? { id: newId(), name, message: '', reason }
      : { ...existing, name };
  });
}
