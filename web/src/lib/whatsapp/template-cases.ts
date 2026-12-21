// Every case that opens WhatsApp with a ready message, and the message it starts with.
// Ajustes shows exactly these texts, and Por atender and Calendario send exactly these texts, so
// no message is used that the agent can't see and change.

export type TemplateGroup = 'Por atender' | 'Calendario' | null;

export const TEMPLATE_CASES = [
  {
    key: 'cobranza',
    label: 'Pago pendiente',
    group: 'Por atender',
    message:
      '¡Hola {{nombre}}! ¿Cómo estás? Solo para recordarte que tienes un pago pendiente de tu póliza {{poliza}}. ¿Te paso los datos para que sea más fácil?',
  },
  {
    key: 'cobranza_gracia',
    label: 'Pago vencido',
    group: 'Por atender',
    message:
      '¡Hola {{nombre}}! ¿Cómo estás? Tu póliza {{poliza}} tiene un pago pendiente. Sigue vigente, pero conviene pagarlo pronto para que no se cancele. ¿Te paso los datos?',
  },
  {
    key: 'cobranza_sin_cobertura',
    label: 'Pago vencido · sin cobertura',
    group: 'Por atender',
    message:
      '¡Hola {{nombre}}! ¿Cómo estás? Se venció el plazo de pago de tu póliza {{poliza}} y por ahora quedó sin cobertura. Me gustaría ayudarte a reactivarla. ¿Lo vemos juntos?',
  },
  {
    key: 'rechazo',
    label: 'Cobro rechazado',
    group: 'Por atender',
    message:
      '¡Hola {{nombre}}! ¿Cómo estás? La aseguradora me avisó que no pasó el cobro de tu póliza {{poliza}}. ¿Lo revisamos juntos? Es rápido.',
  },
  {
    key: 'rechazo_gracia',
    label: 'Cobro rechazado · vencido',
    group: 'Por atender',
    message:
      '¡Hola {{nombre}}! ¿Cómo estás? La aseguradora me avisó que no pasó el cobro de tu póliza {{poliza}}. No te preocupes, sigue vigente y todavía estamos a tiempo de arreglarlo. ¿Te ayudo a revisarlo hoy?',
  },
  {
    key: 'rechazo_sin_cobertura',
    label: 'Cobro rechazado · sin cobertura',
    group: 'Por atender',
    message:
      '¡Hola {{nombre}}! ¿Cómo estás? La aseguradora me avisó que no pasó el cobro de tu póliza {{poliza}} y ya se terminó el plazo para pagar. Me gustaría ayudarte a reactivarla. ¿Tienes un momento para verlo?',
  },
  {
    key: 'renovacion',
    label: 'Renovación',
    group: 'Por atender',
    message:
      '¡Hola {{nombre}}! ¿Cómo estás? Ya se acerca la fecha para renovar tu póliza {{poliza}}. Si quieres, revisamos juntos las opciones para que no te quedes sin cobertura.',
  },
  {
    key: 'cancelacion',
    label: 'Cancelación',
    group: 'Por atender',
    message:
      '¡Hola {{nombre}}! ¿Cómo estás? Me llegó un aviso de cancelación de tu póliza {{poliza}}. Quiero asegurarme de que no te quedes sin cobertura. ¿Platicamos hoy?',
  },
  {
    key: 'mensaje',
    label: 'Mensaje del cliente',
    group: 'Por atender',
    message:
      '¡Hola {{nombre}}! ¿Cómo estás? Ya vi tu mensaje, gracias por escribirme. ¿En qué te puedo ayudar?',
  },
  {
    key: 'cumpleanos',
    label: 'Cumpleaños',
    group: 'Calendario',
    message: '¡Feliz cumpleaños, {{nombre}}! Te deseo un gran día y un año lleno de cosas buenas.',
  },
  {
    key: 'verificacion',
    label: 'Verificación',
    group: 'Calendario',
    message:
      '¡Hola {{nombre}}! ¿Cómo estás? Te escribo para recordarte que se acerca la verificación de tu {{auto}}. ¿Te ayudo con algo para tenerla lista?',
  },
  {
    key: 'general',
    label: 'General',
    group: null,
    message: 'Buenas tardes {{nombre}}, ¿cómo estás?',
  },
] as const satisfies readonly {
  key: string;
  label: string;
  group: TemplateGroup;
  message: string;
}[];

export type TemplateCase = (typeof TEMPLATE_CASES)[number]['key'];

export const TEMPLATE_CASE_KEYS: readonly TemplateCase[] = TEMPLATE_CASES.map(({ key }) => key);

/** Which message a Por atender item uses: its category, split by how late the payment is. */
export function attentionTemplateCase(
  category: 'rechazo' | 'renovacion' | 'cobranza' | 'cancelacion' | 'bot',
  graceState: 'in_grace' | 'grace_expired' | null | undefined,
): TemplateCase {
  if (category === 'bot') return 'mensaje';
  if (category !== 'cobranza' && category !== 'rechazo') return category;
  if (graceState === 'in_grace') return `${category}_gracia`;
  if (graceState === 'grace_expired') return `${category}_sin_cobertura`;
  return category;
}
