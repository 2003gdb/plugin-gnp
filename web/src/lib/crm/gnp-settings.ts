// The agent's "Datos para GNP" as the settings form shows them: text in every box, defaults where nothing
// is saved yet.
import type { GnpSettingsInput } from '@/app/(app)/clientes/portfolio-actions';
import type { Database } from '@/types/database';

type GnpRow = Database['public']['Tables']['agent_gnp_settings']['Row'];

const text = (v: string | null | undefined): string => v ?? '';
const num = (v: number | null | undefined): string =>
  v === null || v === undefined ? '' : String(v);

export function gnpFormValues(row: Partial<GnpRow> | null): GnpSettingsInput {
  const r = row ?? {};
  return {
    business_name: text(r.business_name),
    payment_channel: r.payment_channel ?? 'Intermediario',
    discounts: (r.discounts ?? []).join(', '),
    special_authorization: r.special_authorization === true,
    agent_cua: text(r.agent_cua),
    agent_contract: text(r.agent_contract),
    agent_folio: text(r.agent_folio),
    agent_da: text(r.agent_da),
    distribution_pct: num(r.distribution_pct),
    commission_cession_pct: num(r.commission_cession_pct),
  };
}
