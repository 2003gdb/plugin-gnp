// Every case that opens WhatsApp with a ready message, and the message it starts with.
// Ajustes shows exactly these texts, and Por atender and Calendario send exactly these texts, so
// no message is used that the agent can't see and change.

export const TEMPLATE_CASES = [
  {
    key: 'pago',
    label: 'Pago',
    message:
      '¡Hola {{nombre}}! ¿Cómo estás? Te escribo por el pago de tu póliza {{poliza}}. ¿Lo revisamos juntos? Es rápido.',
  },
  {
    key: 'renovacion',
    label: 'Renovación',
    message:
      '¡Hola {{nombre}}! ¿Cómo estás? Ya se acerca la fecha para renovar tu póliza {{poliza}}. Si quieres, revisamos juntos las opciones para que no te quedes sin cobertura.',
  },
  {
    key: 'cancelacion',
    label: 'Cancelación',
    message:
      '¡Hola {{nombre}}! ¿Cómo estás? Me llegó un aviso de cancelación de tu póliza {{poliza}}. Quiero asegurarme de que no te quedes sin cobertura. ¿Platicamos hoy?',
  },
  {
    key: 'mensaje',
    label: 'Mensaje',
    message:
      '¡Hola {{nombre}}! ¿Cómo estás? Ya vi tu mensaje, gracias por escribirme. ¿En qué te puedo ayudar?',
  },
  {
    key: 'cumpleanos',
    label: 'Cumpleaños',
    message: '¡Feliz cumpleaños, {{nombre}}! Te deseo un gran día y un año lleno de cosas buenas.',
  },
  {
    key: 'verificacion',
    label: 'Verificación',
    message:
      '¡Hola {{nombre}}! ¿Cómo estás? Te escribo para recordarte que se acerca la verificación de tu {{auto}}. ¿Te ayudo con algo para tenerla lista?',
  },
  {
    key: 'general',
    label: 'General',
    message: 'Buenas tardes {{nombre}}, ¿cómo estás?',
  },
] as const satisfies readonly {
  key: string;
  label: string;
  message: string;
}[];

export type TemplateCase = (typeof TEMPLATE_CASES)[number]['key'];

export const TEMPLATE_CASE_KEYS: readonly TemplateCase[] = TEMPLATE_CASES.map(({ key }) => key);

/**
 * Which message a Por atender item uses. A pending and a rejected payment share one first message;
 * the details come up in the conversation.
 */
export function attentionTemplateCase(
  category: 'rechazo' | 'renovacion' | 'cobranza' | 'cancelacion' | 'bot',
): TemplateCase {
  if (category === 'bot') return 'mensaje';
  if (category === 'cobranza' || category === 'rechazo') return 'pago';
  return category;
}
