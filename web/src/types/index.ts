// Shared domain types. Row types come from the generated database.ts (run `npm run db:types` after a migration).
import type { Database } from './database';

type Tables = Database['public']['Tables'];
type Enums = Database['public']['Enums'];

export type Agent = Tables['agents']['Row'];
export type WhatsappConnection = Tables['whatsapp_connections']['Row'];
export type Contact = Tables['contacts']['Row'];

export type ConnectionStatus = Enums['connection_status'];
export type Stage = Enums['contact_stage'];
export type ClientType = Enums['client_type'];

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

/** Standard result for server actions so forms can show errors. */
export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };
