import type { AssistantStatus } from '@/lib/whatsapp/assistant-status';
import type { WhatsappConnection } from '@/types';

type Connection = Pick<WhatsappConnection, 'provider' | 'status' | 'display_phone'> | null;
/** Configuration is not a health check or a claim that a customer received an answer. */
export function engineSidebarStatus(
  enabled: boolean | null,
  connection: Connection,
): AssistantStatus {
  if (enabled === null)
    return {
      tone: 'gray',
      title: 'Estado no disponible',
      detail: 'Consulta los ajustes del motor',
    };
  if (connection?.provider === 'test')
    return { tone: 'gray', title: 'Modo prueba', detail: 'No envía mensajes a WhatsApp' };
  if (!enabled)
    return {
      tone: 'gray',
      title: 'Asistente deshabilitado',
      detail: connection?.display_phone ?? null,
    };
  if (connection?.status !== 'connected')
    return { tone: 'red', title: 'Revisar conexión', detail: 'Asistente habilitado en el motor' };
  return { tone: 'green', title: 'Asistente habilitado', detail: connection.display_phone };
}
