// Shapes of the clients page data, shared by the server reads and the client components.
// Kept apart from the server-only reads so browser code imports no server module.
import type { Contact } from '@/types';
import type { PortfolioState } from './carrier-status';
import type { PolicyListRow } from './policies-list';
import type { Portfolio, RowPolicy } from './portfolio-types';

export type ClientRow = Pick<Contact, 'id' | 'name' | 'wa_id' | 'client_type'> & {
  phone?: string | null | undefined;
  insurers: string[];
  /** Lines of the policies where this person is the contratante. */
  lines?: string[] | undefined;
  /** From the birth date, else the age written in Perfil. */
  age?: number | null | undefined;
  /** Income range from Perfil (`10_20`, `20_40`, `mas_40`). */
  income_range?: string | null | undefined;
  /** Relatives in Familia marked "¿Depende económicamente?". */
  dependents?: number | undefined;
  /** The newest current policy, for the "Póliza" column; null when there is none. */
  policy: RowPolicy | null;
  /** Honest 4-state portfolio classification across all policies + latest carrier observations. */
  portfolioState?: PortfolioState | undefined;
  /** Days until the driving policy event (negative = overdue/past due), or null. */
  urgencyDays?: number | null | undefined;
  /** Short Spanish reason for urgent/attention/cancelled rows, or null. */
  urgencyReason?: string | null | undefined;
};

export interface ClientPage {
  rows: ClientRow[];
  more: boolean;
  /** Set on the Pólizas tab instead of `rows`: every matching policy, one row each. */
  policies?: PolicyListRow[] | undefined;
}

export interface ContactLinks {
  readonly ids: string[];
  readonly message: string | null;
  readonly mfa: boolean;
}

export const EMPTY_CONTACT_LINKS: ContactLinks = { ids: [], message: null, mfa: false };

export type ClientDetail = Pick<
  Contact,
  'id' | 'updated_at' | 'name' | 'wa_id' | 'client_type' | 'lines'
> & {
  phone?: string | null | undefined;
  links: ContactLinks;
  canEditCommercial: boolean;
  portfolio: Portfolio | null;
};

/** The panel's data that does not depend on who is looking (no case links, no edit rights). */
export type ClientRecord = Omit<ClientDetail, 'links' | 'canEditCommercial'>;
