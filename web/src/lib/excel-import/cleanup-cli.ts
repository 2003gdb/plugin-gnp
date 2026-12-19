/* eslint-disable no-console, n/no-process-env -- operator cleanup CLI: dry-run by default; pass --confirm to apply. */
// Idempotent cleanup of Excel-imported data for an agent using the same universal deduction rules
// as src/lib/excel-import/. Runs in dry-run mode unless --confirm is passed.
//   node --env-file=.env.local src/lib/excel-import/cleanup-cli.ts --agent <uuid> [--confirm]
import { parseArgs } from 'node:util';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '../../types/database.ts';
import { isCancellationText, validRfcOrBase } from './checks.ts';
import {
  deduceCorrectedVin,
  deduceEndOn,
  deducePaymentFrequency,
  extractEmbeddedDate,
  parseTolerantDate,
  reconcilePremiums,
} from './deduce.ts';
import { normKey } from './sheet.ts';

const { values } = parseArgs({
  options: {
    agent: { type: 'string' },
    confirm: { type: 'boolean', default: false },
  },
});

const AGENT_ID = values.agent ?? '';
const CONFIRM = values.confirm;
if (AGENT_ID === '') throw new Error('usage: cleanup-cli.ts --agent <uuid> [--confirm]');

const sb: SupabaseClient<Database> = createClient(
  process.env['NEXT_PUBLIC_SUPABASE_URL'] ?? '',
  process.env['SUPABASE_SECRET_KEY'] ?? '',
  { auth: { persistSession: false } },
);

const normPol = (v: string | null | undefined): string => (v ?? '').replace(/^0+/u, '').trim();

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isFormulaJson = (v: unknown): boolean =>
  typeof v === 'string' &&
  (v.includes('"formula"') || v.includes('"sharedFormula"') || v.includes('"error"'));

function appendObs(base: string | null, addition: string): string {
  const t = addition.trim();
  if (t === '') return base ?? '';
  if (base === null || base.trim() === '') return t;
  return base.includes(t) ? base : `${base}\n${t}`;
}

type PolicyRow = Database['public']['Tables']['policies']['Row'];
type VehicleRow = Database['public']['Tables']['vehicles']['Row'];
type ContactRow = Database['public']['Tables']['contacts']['Row'];
type ReceiptObs = Pick<
  Database['public']['Tables']['carrier_receipt_observations']['Row'],
  'policy_number' | 'carrier_status' | 'period_start' | 'period_end' | 'paid_on' | 'amount_centavos'
>;
type PolicyObs = Pick<
  Database['public']['Tables']['carrier_policy_observations']['Row'],
  'policy_number' | 'extra'
>;

async function fetchPages<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error !== null) throw new Error(error.message);
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

function sourceCellsOf(source: Json | null): Record<string, string> {
  if (!isRecord(source)) return {};
  const cells = source['cells'];
  if (!isRecord(cells)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(cells)) {
    if (typeof v === 'string') out[k] = v;
  }
  return out;
}

function sourceRefOf(source: Json | null, fallback: string): string {
  if (!isRecord(source)) return fallback;
  return typeof source['ref'] === 'string' ? source['ref'] : fallback;
}

function cellVal(cells: Record<string, string>, header: string): string {
  const target = normKey(header);
  for (const [k, v] of Object.entries(cells)) {
    if (normKey(k) === target) return v;
  }
  return '';
}

function carrierFrequency(
  receipts: readonly ReceiptObs[],
  totalPremium: number | null,
): string | null {
  if (receipts.length === 0) return null;
  const durations = receipts
    .flatMap((r) => {
      if (r.period_start === null || r.period_end === null) return [];
      const days =
        (Date.parse(`${r.period_end}T00:00:00Z`) - Date.parse(`${r.period_start}T00:00:00Z`)) /
        86400000;
      return Number.isFinite(days) && days > 0 ? [days] : [];
    })
    .sort((a, b) => a - b);
  const medianDays = durations[Math.floor(durations.length / 2)];
  if (medianDays === undefined) return null;
  if (medianDays >= 27 && medianDays <= 33) return 'MENSUAL';
  if (medianDays >= 85 && medianDays <= 96) return 'TRIMESTRAL';
  if (medianDays >= 175 && medianDays <= 190) return 'SEMESTRAL';
  if (medianDays >= 355 && medianDays <= 370) {
    if (totalPremium !== null && totalPremium > 0) {
      const avgAmt = receipts.reduce((s, r) => s + r.amount_centavos / 100, 0) / receipts.length;
      const ratio = avgAmt / totalPremium;
      if (ratio >= 0.4 && ratio <= 0.6) return 'BIANUAL';
    }
    return 'ANUAL';
  }
  return null;
}

async function main(): Promise<void> {
  const [policies, vehicles, contacts, receiptObs, policyObs] = await Promise.all([
    fetchPages<PolicyRow>((a, b) =>
      sb.from('policies').select('*').eq('agent_id', AGENT_ID).range(a, b),
    ),
    fetchPages<VehicleRow>((a, b) =>
      sb.from('vehicles').select('*').eq('agent_id', AGENT_ID).range(a, b),
    ),
    fetchPages<ContactRow>((a, b) =>
      sb.from('contacts').select('*').eq('agent_id', AGENT_ID).range(a, b),
    ),
    fetchPages<ReceiptObs>((a, b) =>
      sb
        .from('carrier_receipt_observations')
        .select('policy_number, carrier_status, period_start, period_end, paid_on, amount_centavos')
        .eq('agent_id', AGENT_ID)
        .range(a, b),
    ),
    fetchPages<PolicyObs>((a, b) =>
      sb
        .from('carrier_policy_observations')
        .select('policy_number, extra')
        .eq('agent_id', AGENT_ID)
        .range(a, b),
    ),
  ]);

  const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
  const receiptsByPol = new Map<string, ReceiptObs[]>();
  for (const r of receiptObs) {
    const k = normPol(r.policy_number);
    if (k !== '') receiptsByPol.set(k, [...(receiptsByPol.get(k) ?? []), r]);
  }
  const knownPolicies = new Set<string>([
    ...policies.map((p) => normPol(p.policy_number)).filter(Boolean),
    ...receiptsByPol.keys(),
    ...policyObs.map((o) => normPol(o.policy_number)).filter(Boolean),
  ]);

  const vehicleUpdates: { id: string; ref: string; from: string | null; to: string }[] = [];
  const policyUpdates: {
    id: string;
    ref: string;
    patch: Database['public']['Tables']['policies']['Update'];
    reasons: string[];
  }[] = [];
  const draftPoliciesToDelete: {
    id: string;
    ref: string;
    vehicleId: string | null;
    deleteVehicle: boolean;
  }[] = [];

  for (const p of policies) {
    const ref = sourceRefOf(p.source, p.id);
    const cells = sourceCellsOf(p.source);
    const hasExcelSource = Object.keys(cells).length > 0;

    const cleanPol =
      p.policy_number !== null && !isFormulaJson(p.policy_number) && p.policy_number.trim() !== ''
        ? p.policy_number
        : null;
    const isGhostOrEmptyDraft =
      hasExcelSource &&
      cleanPol === null &&
      p.total_premium === null &&
      ((p.start_on === null && p.end_on === null) ||
        (cellVal(cells, 'NOMBRE TIT') === '' &&
          cellVal(cells, 'NOMBRE COMPLETO DEL ASEGURADO') === '' &&
          cellVal(cells, 'SERIE') === '' &&
          cellVal(cells, 'PLACAS') === ''));

    if (isGhostOrEmptyDraft) {
      const { data: docs } = await sb.from('client_documents').select('id').eq('policy_id', p.id);
      const { data: fus } = await sb.from('client_followups').select('id').eq('policy_id', p.id);
      if ((docs?.length ?? 0) === 0 && (fus?.length ?? 0) === 0) {
        const isNamelessGhost =
          cellVal(cells, 'NOMBRE TIT') === '' &&
          cellVal(cells, 'NOMBRE COMPLETO DEL ASEGURADO') === '';
        draftPoliciesToDelete.push({
          id: p.id,
          ref,
          vehicleId: p.vehicle_id,
          deleteVehicle: isNamelessGhost,
        });
        continue;
      }
    }

    const patch: Database['public']['Tables']['policies']['Update'] = {};
    const reasons: string[] = [];

    const rawOt = cellVal(cells, 'O.T. DE CANC.');
    const rawFc = cellVal(cells, 'FECHA DE CANC.');
    let vinRecoveredFrom: string | null = null;
    if (p.vehicle_id !== null) {
      const veh = vehicleById.get(p.vehicle_id);
      if (veh !== undefined && veh.vin !== null) {
        const { vin, recoveredFrom } = deduceCorrectedVin(veh.vin, [rawFc, rawOt]);
        if (recoveredFrom !== null && vin !== null && vin !== veh.vin) {
          vinRecoveredFrom = recoveredFrom;
          vehicleUpdates.push({ id: veh.id, ref, from: veh.vin, to: vin });
        }
      }
    }

    const payEntries = Object.entries(cells).filter(([k]) =>
      normKey(k).startsWith('FORMA DE PAGO'),
    );
    const polReceipts = receiptsByPol.get(normPol(cleanPol)) ?? [];
    if (payEntries.length > 1) {
      const fromCarrier = carrierFrequency(polReceipts, p.total_premium);
      const voted =
        fromCarrier ??
        deducePaymentFrequency(
          payEntries.map(([, v]) => v),
          {
            paymentsCount: p.payments_count,
            netPremium: p.net_premium,
            surcharge: p.installment_surcharge,
            totalPremium: p.total_premium,
            tax: p.tax,
            fee: p.policy_fee,
            notesText: `${rawOt} ${p.observations ?? ''}`,
          },
        );
      if (
        voted !== null &&
        voted !== p.payment_frequency &&
        !(p.payment_frequency === 'CONTADO' && voted === 'ANUAL')
      ) {
        patch.payment_frequency = voted;
        reasons.push(`payment_frequency: ${String(p.payment_frequency)} -> ${voted}`);
      }
    }

    const startOn = p.start_on;
    let endOn = p.end_on;
    if (p.issued_on === null) {
      const parsedIssued = parseTolerantDate(cellVal(cells, 'FECHA DE EMISION'));
      if (parsedIssued !== null) {
        patch.issued_on = parsedIssued;
        reasons.push(`issued_on: null -> ${parsedIssued}`);
      }
    }
    if (endOn === null) {
      const parsedEnd = parseTolerantDate(cellVal(cells, 'FECHA DE FINAL'), startOn);
      if (parsedEnd !== null) {
        endOn = parsedEnd;
        patch.end_on = parsedEnd;
        reasons.push(`end_on (typo): null -> ${parsedEnd}`);
      }
    }
    if (startOn !== null && endOn !== null && endOn <= startOn) {
      const carrierAnnualEnd = polReceipts.find(
        (r) =>
          r.period_start === startOn &&
          r.period_end !== null &&
          (Date.parse(`${r.period_end}T00:00:00Z`) - Date.parse(`${startOn}T00:00:00Z`)) /
            86400000 >=
            355,
      )?.period_end;
      const effFreq = patch.payment_frequency ?? p.payment_frequency;
      const fixedEnd =
        carrierAnnualEnd ??
        deduceEndOn(startOn, endOn, { line: p.line, paymentFrequency: effFreq });
      if (fixedEnd !== null && fixedEnd !== endOn) {
        endOn = fixedEnd;
        patch.end_on = fixedEnd;
        reasons.push(`end_on (inverted): ${String(p.end_on)} -> ${fixedEnd}`);
      }
    }
    if (p.payment_date === null && normKey(cellVal(cells, 'FECHA DE PAGO')) === 'PAGADA') {
      if (p.payment_status === null || normKey(p.payment_status) === 'PENDIENTE') {
        patch.payment_status = 'PAGADA';
        reasons.push(`payment_status: ${String(p.payment_status)} -> PAGADA`);
      }
      const paidDates = [
        ...new Set(polReceipts.map((r) => r.paid_on).filter((d): d is string => d !== null)),
      ];
      if (paidDates.length === 1 && paidDates[0] !== undefined) {
        patch.payment_date = paidDates[0];
        reasons.push(`payment_date (carrier): null -> ${paidDates[0]}`);
      }
    }

    const noteCommissionFormula =
      p.review_notes
        .map((n) => /\(fórmula ([^)]+)\)/u.exec(n)?.[1] ?? null)
        .find((f) => f !== null) ?? null;
    const rawExtraEntries = isRecord(p.extra) ? Object.entries(p.extra) : [];
    const extraComVal =
      isRecord(p.extra) && typeof p.extra['COMISIÓN'] === 'string' ? p.extra['COMISIÓN'] : null;
    let extraCommissionFormula: string | null = noteCommissionFormula;
    if (extraCommissionFormula === null && extraComVal !== null && isFormulaJson(extraComVal)) {
      const m = /"formula":"([^"]+)"/u.exec(extraComVal);
      if (m?.[1] !== undefined) extraCommissionFormula = `=${m[1]}`;
      else if (extraComVal.includes('sharedFormula')) extraCommissionFormula = '=AK1*0.1';
    }
    const effFreq = patch.payment_frequency ?? p.payment_frequency;
    const reconciled = reconcilePremiums({
      line: p.line,
      paymentFrequency: effFreq === 'CONTADO' ? 'ANUAL' : effFreq,
      net: p.net_premium,
      fee: p.policy_fee,
      surcharge: p.installment_surcharge,
      tax: p.tax,
      total: p.total_premium,
      commission: p.commission,
      commissionFormula: extraCommissionFormula,
      netCol: noteCommissionFormula !== null ? 'AI' : null,
    });
    if (reconciled.net !== p.net_premium) {
      patch.net_premium = reconciled.net;
      reasons.push(`net_premium: ${String(p.net_premium)} -> ${String(reconciled.net)}`);
    }
    if (reconciled.fee !== p.policy_fee) {
      patch.policy_fee = reconciled.fee;
      reasons.push(`policy_fee: ${String(p.policy_fee)} -> ${String(reconciled.fee)}`);
    }
    if (reconciled.surcharge !== p.installment_surcharge) {
      patch.installment_surcharge = reconciled.surcharge;
      reasons.push(
        `installment_surcharge: ${String(p.installment_surcharge)} -> ${String(reconciled.surcharge)}`,
      );
    }
    if (reconciled.commission !== p.commission) {
      patch.commission = reconciled.commission;
      reasons.push(`commission: ${String(p.commission)} -> ${String(reconciled.commission)}`);
    }

    if (
      /^\d{9,14}$/u.test(rawFc.trim()) &&
      knownPolicies.has(normPol(rawFc)) &&
      (p.previous_policy_number === null ||
        normKey(p.previous_policy_number) === normKey(p.insurer))
    ) {
      patch.previous_policy_number = rawFc.trim();
      reasons.push(
        `previous_policy_number: ${String(p.previous_policy_number)} -> ${rawFc.trim()}`,
      );
    }

    if (p.cancel_ot !== null || rawFc !== '') {
      const realCancel =
        p.cancelled ||
        isCancellationText(p.cancel_ot ?? '') ||
        isCancellationText(rawFc) ||
        p.cancel_date !== null;

      if (realCancel) {
        if (p.cancel_date === null) {
          const embedded = extractEmbeddedDate(p.cancel_ot ?? '', startOn, endOn);
          if (embedded !== null) {
            patch.cancel_date = embedded;
            reasons.push(`cancel_date (embedded): null -> ${embedded}`);
          }
        }
      } else if (p.cancel_ot !== null) {
        const isOnlySeriesFix =
          vinRecoveredFrom !== null && normKey(p.cancel_ot) === 'CORREGIR SERIE';
        const isOnlyVinRepeat =
          p.vehicle_id !== null &&
          normKey(p.cancel_ot) === normKey(vehicleById.get(p.vehicle_id)?.vin ?? '');
        if (!isOnlySeriesFix && !isOnlyVinRepeat) {
          const nextObs = appendObs(p.observations, p.cancel_ot).slice(0, 2000);
          if (nextObs !== p.observations) {
            patch.observations = nextObs;
            reasons.push(`observations += "${p.cancel_ot}"`);
          }
        }
        patch.cancel_ot = null;
        reasons.push(`cancel_ot cleared (non-cancellation: "${p.cancel_ot}")`);
      }
    }

    const keptExtraEntries: [string, Json][] = [];
    let extraChanged = false;
    for (const [k, v] of rawExtraEntries) {
      if (isFormulaJson(v)) {
        extraChanged = true;
        reasons.push(`extra["${k}"] formula JSON removed`);
      } else if (
        normKey(k) === 'FECHA DE CANC.' &&
        (v === vinRecoveredFrom || patch.previous_policy_number === v)
      ) {
        extraChanged = true;
        reasons.push(`extra["${k}"] moved to structured field`);
      } else if (
        (normKey(k) === 'FECHA DE FINAL' && (patch.end_on !== undefined || p.end_on !== null)) ||
        (normKey(k) === 'FECHA DE EMISION' &&
          (patch.issued_on !== undefined || p.issued_on !== null)) ||
        (normKey(k) === 'FECHA DE PAGO' &&
          (patch.payment_status === 'PAGADA' || p.payment_date !== null))
      ) {
        extraChanged = true;
        reasons.push(`extra["${k}"] recovered into date/status`);
      } else if (
        typeof v === 'string' ||
        typeof v === 'number' ||
        typeof v === 'boolean' ||
        v === null
      ) {
        keptExtraEntries.push([k, v]);
      }
    }
    if (extraChanged) patch.extra = Object.fromEntries(keptExtraEntries);

    if (p.review_notes.length > 0) {
      patch.review_notes = [];
      reasons.push(`review_notes cleared (${String(p.review_notes.length)})`);
    }

    if (Object.keys(patch).length > 0) {
      policyUpdates.push({ id: p.id, ref, patch, reasons });
    }
  }

  const invalidRfcContacts = contacts.filter(
    (c) => c.rfc !== null && c.rfc.trim() !== '' && !validRfcOrBase(c.rfc.trim().toUpperCase()),
  );

  const byNormName = new Map<string, ContactRow[]>();
  for (const c of contacts) {
    const k = normKey(c.name);
    if (k !== '') byNormName.set(k, [...(byNormName.get(k) ?? []), c]);
  }
  const duplicateMerges: { keep: ContactRow; drop: ContactRow; reason: string }[] = [];
  for (const [name, list] of byNormName) {
    if (list.length < 2) continue;
    const bases = new Set(
      list
        .map((c) => (c.rfc ?? '').trim().toUpperCase())
        .filter((r) => validRfcOrBase(r))
        .map((r) => r.slice(0, 10)),
    );
    if (bases.size > 1) continue;
    const sorted = [...list].sort((a, b) => {
      const aFull = (a.rfc ?? '').length >= 12 ? 1 : 0;
      const bFull = (b.rfc ?? '').length >= 12 ? 1 : 0;
      if (aFull !== bFull) return bFull - aFull;
      const aPhone = a.wa_id !== null ? 2 : a.phone !== null ? 1 : 0;
      const bPhone = b.wa_id !== null ? 2 : b.phone !== null ? 1 : 0;
      if (aPhone !== bPhone) return bPhone - aPhone;
      return a.created_at.localeCompare(b.created_at);
    });
    const keep = sorted[0];
    if (keep === undefined) continue;
    for (const drop of sorted.slice(1)) {
      duplicateMerges.push({
        keep,
        drop,
        reason: `same name "${name}" + compatible RFC (${String(drop.rfc)} -> ${String(keep.rfc)})`,
      });
    }
  }

  console.log(`\n=== CLEANUP PLAN (${CONFIRM ? 'APPLYING' : 'DRY RUN'}) ===`);
  console.log(`Vehicle VIN fixes: ${String(vehicleUpdates.length)}`);
  for (const v of vehicleUpdates) console.log(`  [VIN] ${v.ref}: ${String(v.from)} -> ${v.to}`);

  console.log(`\nDraft / ghost policies to remove: ${String(draftPoliciesToDelete.length)}`);
  for (const d of draftPoliciesToDelete) {
    console.log(`  [DEL POLICY] ${d.ref} (${d.id}) deleteVehicle=${String(d.deleteVehicle)}`);
  }

  const substantivePolicyUpdates = policyUpdates.filter((u) =>
    Object.keys(u.patch).some((k) => k !== 'review_notes'),
  );
  console.log(
    `\nPolicy updates: ${String(policyUpdates.length)} total (${String(substantivePolicyUpdates.length)} data fixes + ${String(policyUpdates.length - substantivePolicyUpdates.length)} review_notes-only clears)`,
  );
  for (const u of substantivePolicyUpdates) {
    console.log(
      `  [POLICY] ${u.ref}: ${u.reasons.filter((r) => !r.startsWith('review_notes')).join(' | ')}`,
    );
  }

  console.log(`\nInvalid contact RFCs to null: ${String(invalidRfcContacts.length)}`);
  for (const c of invalidRfcContacts) console.log(`  [RFC] ${c.name}: "${String(c.rfc)}" -> null`);

  console.log(`\nDuplicate contacts to merge: ${String(duplicateMerges.length)}`);
  for (const m of duplicateMerges) {
    console.log(
      `  [MERGE] ${m.drop.id} (${String(m.drop.rfc)}, phone=${String(m.drop.phone)}) -> ${m.keep.id} (${String(m.keep.rfc)}, phone=${String(m.keep.phone)}) | ${m.reason}`,
    );
  }

  if (!CONFIRM) {
    console.log('\nDry run complete. Re-run with --confirm to apply.');
    return;
  }

  for (const v of vehicleUpdates) {
    const { error } = await sb
      .from('vehicles')
      .update({ vin: v.to })
      .eq('id', v.id)
      .eq('agent_id', AGENT_ID);
    if (error !== null) throw new Error(`vehicle ${v.id}: ${error.message}`);
  }

  for (const d of draftPoliciesToDelete) {
    const { error: ppErr } = await sb
      .from('policy_people')
      .delete()
      .eq('policy_id', d.id)
      .eq('agent_id', AGENT_ID);
    if (ppErr !== null) throw new Error(`policy_people ${d.id}: ${ppErr.message}`);
    const { error: pErr } = await sb
      .from('policies')
      .delete()
      .eq('id', d.id)
      .eq('agent_id', AGENT_ID);
    if (pErr !== null) throw new Error(`policy ${d.id}: ${pErr.message}`);
    if (d.deleteVehicle && d.vehicleId !== null) {
      const { error: vErr } = await sb
        .from('vehicles')
        .delete()
        .eq('id', d.vehicleId)
        .eq('agent_id', AGENT_ID);
      if (vErr !== null) throw new Error(`ghost vehicle ${d.vehicleId}: ${vErr.message}`);
    }
  }

  for (const u of policyUpdates) {
    const { error } = await sb
      .from('policies')
      .update(u.patch)
      .eq('id', u.id)
      .eq('agent_id', AGENT_ID);
    if (error !== null) throw new Error(`policy ${u.ref}: ${error.message}`);
  }

  for (const c of invalidRfcContacts) {
    const { error } = await sb
      .from('contacts')
      .update({ rfc: null })
      .eq('id', c.id)
      .eq('agent_id', AGENT_ID);
    if (error !== null) throw new Error(`contact rfc ${c.id}: ${error.message}`);
  }

  for (const m of duplicateMerges) {
    const { data: dropLinks } = await sb
      .from('policy_people')
      .select('policy_id, role')
      .eq('agent_id', AGENT_ID)
      .eq('contact_id', m.drop.id);
    for (const link of dropLinks ?? []) {
      await sb
        .from('policy_people')
        .upsert(
          { agent_id: AGENT_ID, policy_id: link.policy_id, contact_id: m.keep.id, role: link.role },
          { onConflict: 'policy_id,contact_id,role', ignoreDuplicates: true },
        );
    }
    await sb.from('policy_people').delete().eq('agent_id', AGENT_ID).eq('contact_id', m.drop.id);

    await sb
      .from('vehicles')
      .update({ contact_id: m.keep.id })
      .eq('agent_id', AGENT_ID)
      .eq('contact_id', m.drop.id);
    await sb
      .from('client_documents')
      .update({ contact_id: m.keep.id })
      .eq('agent_id', AGENT_ID)
      .eq('contact_id', m.drop.id);
    await sb
      .from('client_followups')
      .update({ contact_id: m.keep.id })
      .eq('agent_id', AGENT_ID)
      .eq('contact_id', m.drop.id);
    await sb
      .from('contacts')
      .update({ group_main_id: m.keep.id })
      .eq('agent_id', AGENT_ID)
      .eq('group_main_id', m.drop.id);
    await sb
      .from('not_family')
      .delete()
      .eq('agent_id', AGENT_ID)
      .or(`contact_id.eq.${m.drop.id},other_id.eq.${m.drop.id}`);

    const keepPatch: Database['public']['Tables']['contacts']['Update'] = {};
    if (m.keep.phone === null && m.drop.phone !== null) keepPatch.phone = m.drop.phone;
    else if (m.keep.phone !== null && m.drop.phone !== null && m.keep.phone !== m.drop.phone) {
      keepPatch.notes = appendObs(m.keep.notes, `Tel. alterno: ${m.drop.phone}`);
    }
    if (m.keep.email === null && m.drop.email !== null) keepPatch.email = m.drop.email;
    const transferWa = m.keep.wa_id === null && m.drop.wa_id !== null ? m.drop.wa_id : null;

    const { error: delErr } = await sb
      .from('contacts')
      .delete()
      .eq('id', m.drop.id)
      .eq('agent_id', AGENT_ID);
    if (delErr !== null) throw new Error(`delete dup contact ${m.drop.id}: ${delErr.message}`);

    if (transferWa !== null) keepPatch.wa_id = transferWa;
    if (Object.keys(keepPatch).length > 0) {
      const { error: updErr } = await sb
        .from('contacts')
        .update(keepPatch)
        .eq('id', m.keep.id)
        .eq('agent_id', AGENT_ID);
      if (updErr !== null) throw new Error(`update kept contact ${m.keep.id}: ${updErr.message}`);
    }
    await sb.rpc('refresh_contact_insurers', { p_contact: m.keep.id });
  }

  console.log('\nApplied all cleanup updates cleanly.');
}

void main();
/* eslint-enable no-console, n/no-process-env -- end of operator CLI */
