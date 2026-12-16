import 'server-only';

// Reads for the client panel: one client with its policies, each policy's carrier state and receipts.
// queryClientRecord takes the agent and a client; the agent's own page passes its signed-in client
// (RLS), the admin "ver como" passes the service client (lib/admin/view-as.ts).
import type { SupabaseClient } from '@supabase/supabase-js';
import { ISSUE_TEXT } from '@/lib/engine-portal/result';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';
import type { Database } from '@/types/database';
import { requireCrmReader } from './agenda-session';
import { loadCarrierSnapshotForPolicies } from './attention-queue-data';
import {
  classifyPolicy,
  mexicoToday,
  snapshotFor,
  type ReceiptObservationSummary,
} from './carrier-status';
import { contactLinks } from './client-links';
import { EMPTY_CONTACT_LINKS, type ClientDetail, type ClientRecord } from './client-types';
import { loadPortfolio } from './portfolio-data';
import { carrierStateOf, type Portfolio, type PolicyCarrierReceipt } from './portfolio-types';
import { contractedLines, contractedPolicies } from './policy-lines';

type Db = SupabaseClient<Database>;
type Supabase = Awaited<ReturnType<typeof createClient>>;

const DETAIL_COLUMNS = 'id, updated_at, name, wa_id, phone, client_type';

async function loadRenewedNumbers(
  db: Db,
  agentId: string,
  policyNumbers: readonly string[],
): Promise<string[]> {
  if (policyNumbers.length === 0) return [];
  const { data } = await db
    .from('policies')
    .select('previous_policy_number')
    .eq('agent_id', agentId)
    .in('previous_policy_number', [...policyNumbers]);
  return (data ?? [])
    .map((row) => row.previous_policy_number)
    .filter((num): num is string => num !== null);
}

function toCarrierReceipt(
  r: ReceiptObservationSummary,
  reportKind: PolicyCarrierReceipt['reportKind'] = r.report_kind,
  pendingAfterPaid = false,
): PolicyCarrierReceipt {
  return {
    externalFolio: r.external_folio,
    reportKind,
    carrierStatus: r.carrier_status,
    amountCentavos: r.amount_centavos ?? null,
    currency: r.currency ?? 'MXN',
    periodStart: r.period_start,
    periodEnd: r.period_end,
    paidOn: r.paid_on ?? null,
    cancelledOn: r.cancelled_on ?? null,
    channel: r.channel,
    ...(pendingAfterPaid ? { pendingAfterPaid: true } : {}),
  };
}

async function enrichPortfolioCarrierState(
  db: Db,
  agentId: string,
  portfolio: Portfolio,
): Promise<Portfolio> {
  if (portfolio.policies.length === 0) return portfolio;
  const policyNumbers = [
    ...new Set(
      portfolio.policies
        .map((p) => p.policy_number)
        .filter((n): n is string => n !== null && n !== ''),
    ),
  ];
  const [snapshot, renewedFromDb] = await Promise.all([
    loadCarrierSnapshotForPolicies(agentId, policyNumbers),
    loadRenewedNumbers(db, agentId, policyNumbers),
  ]);
  const renewedNumbers = new Set<string>(renewedFromDb);
  for (const p of portfolio.policies) {
    if (p.previous_policy_number !== null) renewedNumbers.add(p.previous_policy_number);
  }
  const today = mexicoToday();
  const policies = portfolio.policies.map((p) => {
    const {
      receipts: rawReceipts,
      renewal,
      cancellation,
      unconfirmed,
      paidConflictFolios,
    } = snapshotFor(snapshot, p.insurer, p.policy_number);
    const c = classifyPolicy({
      policy: p,
      receipts: rawReceipts,
      renewal,
      cancellation,
      today,
      renewedPolicyNumbers: renewedNumbers,
    });
    // A cancelled policy has nothing left to pay, so a receipt to confirm would only be noise.
    const toConfirm = c.state === 'cancelada' ? [] : unconfirmed;
    const carrier_receipts = [
      ...rawReceipts
        .filter((r) => !r.is_additional_contribution)
        .map((r) =>
          toCarrierReceipt(
            r,
            r.report_kind,
            r.report_kind === 'paid_receipts' && paidConflictFolios.has(r.external_folio),
          ),
        ),
      ...toConfirm.map((r) => toCarrierReceipt(r, 'unconfirmed_payment')),
    ];
    return {
      ...p,
      carrier_state: carrierStateOf(c),
      carrier_receipts,
    };
  });
  return { ...portfolio, policies };
}

/** What the client panel shows of one client, or null when the client is not this agent's. */
export async function queryClientRecord(
  db: Db,
  agentId: string,
  id: string,
): Promise<ClientRecord | null> {
  const { data, error } = await db
    .from('contacts')
    .select(DETAIL_COLUMNS)
    .eq('id', id)
    .eq('agent_id', agentId)
    .maybeSingle();
  if (error !== null) {
    logger.error('client_detail_failed', { code: error.code });
    throw new Error('No se pudo cargar este cliente.');
  }
  if (data === null) return null;
  const portfolio = await loadPortfolio(db, agentId, id);
  return {
    ...data,
    lines: contractedLines(contractedPolicies(portfolio, id)),
    portfolio:
      portfolio === null ? null : await enrichPortfolioCarrierState(db, agentId, portfolio),
  };
}

/** Everything the client panel shows, or null when the client is not the agent's. */
export async function loadClientDetail(
  id: string,
  supabase?: Supabase,
): Promise<ClientDetail | null> {
  const reader = await requireCrmReader();
  const record = await queryClientRecord(supabase ?? (await createClient()), reader.agentId, id);
  if (record === null) return null;
  const links = !reader.hasBotEngine
    ? EMPTY_CONTACT_LINKS
    : reader.engineSession.ok
      ? await contactLinks(record, reader.engineSession.value)
      : {
          ids: [],
          message: ISSUE_TEXT[reader.engineSession.error],
          mfa: reader.engineSession.error === 'mfa',
        };
  return { ...record, canEditCommercial: true, links };
}
