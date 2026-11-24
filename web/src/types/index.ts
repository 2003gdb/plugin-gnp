// Shared domain types. Row types come from the generated database.ts (run `npm run db:types` after a migration).
import type { Database } from './database';

type Tables = Database['public']['Tables'];
type Enums = Database['public']['Enums'];

export type Agent = Tables['agents']['Row'];
export type WhatsappConnection = Tables['whatsapp_connections']['Row'];
export type Contact = Tables['contacts']['Row'];
export type Message = Tables['messages']['Row'];

export type ConnectionStatus = Enums['connection_status'];
export type Stage = Enums['contact_stage'];
export type ClientType = Enums['client_type'];
export type Sender = Enums['message_sender'];

/** Labels shown to agents for each CRM stage, in pipeline order. */
export const STAGES: { value: Stage; label: string }[] = [
  { value: 'nuevo', label: 'Nuevo' },
  { value: 'en_proceso', label: 'En proceso' },
  { value: 'listo', label: 'Pendiente de cotizar' },
  { value: 'cotizado', label: 'Cotizado' },
  { value: 'cerrado', label: 'Cerrado' },
];

/** Labels for the kind of client. Separate from the stage: a client can be buying another policy. */
export const CLIENT_TYPES: { value: ClientType; label: string }[] = [
  { value: 'prospecto', label: 'Prospecto' },
  { value: 'cliente', label: 'Cliente' },
  { value: 'antiguo_cliente', label: 'Antiguo cliente' },
];

/** Insurance lines a client can have; several per client. Same list as the check in the database. */
export const LINES = [
  { value: 'autos', label: 'Autos' },
  { value: 'vida', label: 'Vida' },
  { value: 'gastos_medicos', label: 'Gastos médicos' },
  { value: 'hogar', label: 'Hogar' },
  { value: 'danos', label: 'Daños' },
  { value: 'otro', label: 'Otro' },
] as const;
export type Line = (typeof LINES)[number]['value'];

/** What the bot collected about the customer. Free form so the real bot can add fields. */
export type ContactData = Record<string, string>;

// ---------------------------------------------------------------- message pipeline

/** A customer message, already normalized from Kapso or the in-portal simulator. */
export interface InboundMessage {
  /** Routes the message to an agent: Meta phone_number_id, or "sim:<agentId>" for the simulator. */
  phoneNumberId: string;
  /** Customer id: WhatsApp number digits, or a simulator id. */
  from: string;
  /** Customer profile name, when known. */
  contactName?: string;
  text: string;
  /** "media" = photo, audio, sticker... stored as a note for the agent, never sent to the bot. Default "text". */
  kind?: 'text' | 'media';
  /** Provider message id, used to drop duplicate deliveries. */
  providerMessageId?: string;
}

/** WhatsApp could not deliver a message we sent (Kapso whatsapp.message.failed). `error` is plain Spanish. */
export interface MessageFailure {
  providerMessageId: string;
  error: string;
}

/** A message the agent sent from the WhatsApp Business app (Kapso echo, origin "business_app"). */
export interface AgentEcho {
  phoneNumberId: string;
  to: string;
  text: string;
  providerMessageId?: string;
}

/** Everything the bot needs to answer one message. */
export interface BotInput {
  agent: Pick<Agent, 'id' | 'name'>;
  contact: Pick<Contact, 'id' | 'name' | 'stage' | 'data'>;
  /** Conversation so far, oldest first, including the new customer message. */
  history: Pick<Message, 'sender' | 'body'>[];
  text: string;
}

export interface BotOutput {
  /** Messages to send to the customer, in order. Empty = stay silent. */
  replies: string[];
  /** Fields to merge into contact.data. */
  data?: ContactData;
  name?: string;
  stage?: Stage;
}

/** The bot is swappable: implement this and register it in src/lib/bot/index.ts. */
export interface BotEngine {
  reply(input: BotInput): Promise<BotOutput>;
}

/** Where outgoing messages go. Simulator only stores them; Kapso sends them to WhatsApp. */
export interface Channel {
  sendText(args: {
    phoneNumberId: string;
    to: string;
    text: string;
  }): Promise<{ providerMessageId?: string }>;
}

/** Standard result for server actions so forms can show errors. */
export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };
