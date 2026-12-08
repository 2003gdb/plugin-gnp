// Two simple WhatsApp states in the CRM: connected vs. not yet connected (plus test mode).
// Pure: no I/O.
import type { WhatsappConnection } from '@/types';

export type WhatsappCrmConnection = Pick<
  WhatsappConnection,
  'provider' | 'status' | 'display_phone'
> | null;

export type WhatsappCrmStatus =
  | {
      readonly kind: 'connected';
      readonly tone: 'green';
      readonly label: string;
      readonly detail: string | null;
    }
  | {
      readonly kind: 'not_connected';
      readonly tone: 'gray';
      readonly label: string;
      readonly detail: null;
    }
  | {
      readonly kind: 'test';
      readonly tone: 'gray';
      readonly label: string;
      readonly detail: string;
    };

/** Maps a stored connection row to the minimal CRM WhatsApp state. */
export function whatsappCrmStatus(connection: WhatsappCrmConnection): WhatsappCrmStatus {
  if (connection?.provider === 'test') {
    return {
      kind: 'test',
      tone: 'gray',
      label: 'Modo prueba',
      detail: 'Los mensajes no salen a WhatsApp.',
    };
  }
  if (connection?.status === 'connected') {
    return {
      kind: 'connected',
      tone: 'green',
      label: 'Conectado',
      detail: connection.display_phone,
    };
  }
  return {
    kind: 'not_connected',
    tone: 'gray',
    label: 'Sin conectar',
    detail: null,
  };
}
