// What the menu says about the assistant: is it answering customers right now, and from which number.
// Pure: no I/O.
import type { Agent, WhatsappConnection } from '@/types';

export type AssistantTone = 'green' | 'red' | 'gray';

export interface AssistantStatus {
  tone: AssistantTone;
  title: string;
  detail: string | null;
}

type ConnectionView = Pick<WhatsappConnection, 'provider' | 'status' | 'display_phone'> | null;

export function assistantStatus(
  botEnabled: Agent['bot_enabled'],
  connection: ConnectionView,
): AssistantStatus {
  // A test account looks like a connected agent, so the owner sees what agents see. It has no real
  // number (its display_phone is a label), so it shows none.
  const test = connection?.provider === 'test';
  if (connection === null || (!test && connection.status !== 'connected'))
    return {
      tone: 'red',
      title: 'Asistente sin WhatsApp',
      detail: 'Tus clientes no reciben respuestas',
    };
  const phone = test ? null : connection.display_phone;
  if (!botEnabled) return { tone: 'gray', title: 'Asistente en pausa', detail: phone };
  return { tone: 'green', title: 'Asistente activo', detail: phone };
}
