import type { AssistantStatus } from '@/lib/whatsapp/assistant-status';
import { whatsappCrmStatus } from '@/lib/whatsapp/crm-status';
import type { WhatsappCrmConnection } from '@/lib/whatsapp/crm-status';

/** Configuration is not a health check or a claim that a customer received an answer. */
export function engineSidebarStatus(
  enabled: boolean | null,
  connection: WhatsappCrmConnection,
): AssistantStatus {
  if (enabled === null)
    return {
      tone: 'gray',
      title: 'Estado no disponible',
      detail: 'Consulta los ajustes del motor',
    };
  const whatsapp = whatsappCrmStatus(connection);
  if (whatsapp.kind === 'test')
    return { tone: 'gray', title: 'Modo prueba', detail: 'No envía mensajes a WhatsApp' };
  if (whatsapp.kind === 'not_connected')
    return { tone: 'gray', title: 'WhatsApp sin conectar', detail: null };
  if (!enabled)
    return {
      tone: 'gray',
      title: 'Asistente deshabilitado',
      detail: whatsapp.detail,
    };
  return { tone: 'green', title: 'Asistente habilitado', detail: whatsapp.detail };
}
