// Shared domain types. Row types come from the generated database.ts (run `npm run db:types` after a migration).
import type { Database } from './database';

type Tables = Database['public']['Tables'];
type Enums = Database['public']['Enums'];

export type Agent = Tables['agents']['Row'];
export type WhatsappConnection = Tables['whatsapp_connections']['Row'];
export type Contact = Tables['contacts']['Row'];

export type ConnectionStatus = Enums['connection_status'];
export type ClientType = Enums['client_type'];

/** Labels for the kind of client. */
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

/** Standard result for server actions so forms can show errors. */
export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

/** An account that works in a client portfolio: its owner (admin) or one the admin added. */
export interface PortfolioAccount {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly admin: boolean;
}

/** A just-created account: its temporary password is shown to the admin once, never stored. */
export interface CreatedPortfolioAccount {
  readonly account: PortfolioAccount;
  readonly tempPassword: string;
  /** False when the sign-in email could not be sent; the admin shares the access instead. */
  readonly emailSent: boolean;
}
