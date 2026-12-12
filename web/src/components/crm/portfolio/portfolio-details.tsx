'use client';

// "Pólizas" tab inside the client drawer: clean 3-layer policy cards with insurer/ramo/number/copy,
// carrier-derived Estado with hover tooltip, urgent vs. calm next-payment strip, spacious review
// notes, expandable carrier receipt history, inline policy editing, "+ Póliza", and unlinked follow-ups.
import { useState, type JSX } from 'react';
import { classifyPolicy, mexicoToday } from '@/lib/crm/carrier-status';
import { formatPolicyNumber } from '@/lib/crm/policy-number';
import { orText, receiptText, type PolicyView, type Portfolio } from '@/lib/crm/portfolio-types';
import { LINES } from '@/types';
import { AttentionInfo } from '../attention-v2/attention-info';
import type { FollowupStatusPatch, QueueEntry } from '../attention-v2/helpers';
import { Pill } from '../avatar';
import { CopyPolicyButton } from '../copy-policy-button';
import { InsurerTag } from '../insurer-badge';
import { LineIcon } from '../line-badge';
import { policyStateInfo, policyStatePill, type PolicyStateInput } from '../policy-state-pill';
import { AddForms } from './add-forms';
import { PolicyFollowupItem } from './policy-followup-control';
import { partitionClientFollowups } from './policy-followups';
import {
  buildReceiptHistory,
  formatShortDateMx,
  nextUpcomingReceipt,
  paymentSummaryLabel,
  type ReceiptDisplayKind,
} from './policy-receipts';
import { PortfolioFields, PortfolioKeyValues, vehicleLabel } from './section';

const ROLE: Record<string, string> = {
  contratante: 'Contratante',
  conductor: 'Conductor',
  asegurado: 'Asegurado',
  beneficiario: 'Beneficiario',
};

const RECEIPT_BADGE_STYLE: Record<ReceiptDisplayKind, string> = {
  rechazado: 'bg-red-50 text-red-700',
  exigible: 'bg-amber-50 text-amber-800',
  proximo: 'bg-neutral-100 text-neutral-600',
  pagado: 'bg-emerald-50 text-emerald-700',
  cancelado: 'bg-neutral-100 text-neutral-500 line-through',
};

const dateMx = (iso: string | null): string => formatShortDateMx(iso) ?? '—';

const lineLabel = (line: string | null, hasVehicle: boolean): string => {
  if (line === null) return hasVehicle ? 'Autos' : 'Póliza';
  return LINES.find((l) => l.value === line)?.label ?? line;
};

function resolvePolicyStateInput(policy: PolicyView, today: string): PolicyStateInput {
  if (policy.carrier_state !== undefined) return policy.carrier_state;
  const c = classifyPolicy({ policy, receipts: [], renewal: undefined, today });
  return { state: c.state, urgencyDays: c.daysUntil, urgencyReason: c.reason };
}

function contratanteOfOtherPerson(
  policy: PolicyView,
  personId: string,
): { readonly name: string; readonly gender: string | null } | null {
  const contratante = policy.people.find((x) => x.role === 'contratante');
  if (contratante === undefined || contratante.contact_id === personId) return null;
  return {
    name: orText(contratante.name, 'sin nombre'),
    gender: contratante.gender ?? null,
  };
}

function GenderIcon({ gender }: { readonly gender: string | null | undefined }): JSX.Element {
  if (gender === 'femenino') {
    return (
      <svg
        width="13"
        height="13"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-label="Mujer"
        className="inline-block shrink-0 text-rose-500"
      >
        <title>Mujer</title>
        <circle cx="8" cy="5.5" r="3.5" />
        <path d="M8 9v5.5M5.5 12h5" />
      </svg>
    );
  }
  if (gender === 'masculino') {
    return (
      <svg
        width="13"
        height="13"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-label="Hombre"
        className="inline-block shrink-0 text-sky-600"
      >
        <title>Hombre</title>
        <circle cx="6.5" cy="9.5" r="3.5" />
        <path d="M9.2 6.8 13.5 2.5M10 2.5h3.5V6" />
      </svg>
    );
  }
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-label="Familiar"
      className="inline-block shrink-0 text-neutral-400"
    >
      <title>Contratante</title>
      <circle cx="8" cy="5.5" r="2.5" />
      <path d="M3.5 13.5a4.5 4.5 0 0 1 9 0" />
    </svg>
  );
}

function PolicyRowItem(props: {
  readonly policy: PolicyView;
  readonly personId: string;
  readonly carName: string | undefined;
  readonly today: string;
  readonly followups: readonly QueueEntry[];
  readonly agentId: string | undefined;
  readonly onFollowupChange: (patch: FollowupStatusPatch) => void;
}): JSX.Element {
  const [editingOpen, setEditingOpen] = useState(false);
  const [receiptsOpen, setReceiptsOpen] = useState(false);
  const p = props.policy;
  const number = p.policy_number === null ? null : formatPolicyNumber(p.policy_number);
  const stateInput = resolvePolicyStateInput(p, props.today);
  const state = policyStatePill(stateInput);
  const stateInfo = policyStateInfo(stateInput);
  const maybeCancelled = !p.cancelled && (p.cancel_ot !== null || p.cancel_date !== null);
  const excelReceipts = p.receipts instanceof Array ? p.receipts : [];
  const otherHolder = contratanteOfOtherPerson(p, props.personId);
  const ramo = lineLabel(p.line, p.vehicle_id !== null);
  const lineKey = p.line ?? (p.vehicle_id !== null ? 'autos' : null);
  const car = props.carName?.trim() ?? '';
  const paymentSummary = paymentSummaryLabel(p.payment_channel, p.payment_frequency);
  const receiptHistory = buildReceiptHistory(p.carrier_receipts);
  const nextPayment = !p.cancelled ? nextUpcomingReceipt(p.carrier_receipts) : null;
  const hasUrgentFollowup = props.followups.some(
    (entry) => entry.status === 'pendiente' && entry.origin === 'urgent',
  );
  const hasNotices = maybeCancelled || p.review_notes.length > 0;

  return (
    <article
      className={`rounded-lg border bg-white transition-colors ${
        hasUrgentFollowup ? 'border-red-200/90' : 'border-neutral-200/80'
      }`}
    >
      {otherHolder !== null ? (
        <div className="flex items-center gap-1.5 rounded-t-lg border-b border-neutral-100 bg-neutral-50/70 px-3.5 py-1.5 text-xs text-neutral-600">
          <GenderIcon gender={otherHolder.gender} />
          <span className="text-neutral-400">Titular:</span>
          <span className="truncate font-medium text-neutral-800">{otherHolder.name}</span>
        </div>
      ) : null}

      {/* Layer 1: Identity & Estado */}
      <div className="flex items-start justify-between gap-3 px-3.5 pt-3.5 pb-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <InsurerTag name={p.insurer} />
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-neutral-900">
              {lineKey === null ? null : <LineIcon line={lineKey} size={15} />}
              {ramo}
            </span>
            {number === null ? null : (
              <>
                <span aria-hidden className="text-neutral-300">
                  ·
                </span>
                <span className="inline-flex items-center gap-0.5 font-mono text-[13px] text-neutral-600 tabular-nums">
                  {number}
                  <CopyPolicyButton number={number} />
                </span>
              </>
            )}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-neutral-500">
            {car !== '' ? (
              <>
                <span className="text-neutral-700">{car}</span>
                <span aria-hidden className="text-neutral-300">
                  ·
                </span>
              </>
            ) : null}
            {paymentSummary !== null ? (
              <>
                <span>{paymentSummary}</span>
                <span aria-hidden className="text-neutral-300">
                  ·
                </span>
              </>
            ) : null}
            <span className="tabular-nums">vence {dateMx(p.end_on)}</span>
          </div>
        </div>

        <div className="shrink-0 pt-0.5">
          <AttentionInfo label={state.label} text={stateInfo} align="right">
            <Pill tone={state.tone}>{state.label}</Pill>
          </AttentionInfo>
        </div>
      </div>

      {/* Layer 2a: Active follow-ups (urgent / actionable) */}
      {props.followups.length > 0 ? (
        <div
          className={`mx-3.5 mb-2.5 divide-y rounded-lg border ${
            hasUrgentFollowup
              ? 'divide-red-100 border-red-100 bg-red-50/50'
              : 'divide-neutral-100 border-neutral-100 bg-neutral-50/70'
          }`}
        >
          {props.followups.map((entry) => (
            <div key={entry.item.itemKey} className="px-3 py-2.5">
              <PolicyFollowupItem
                entry={entry}
                fallbackContactId={props.personId}
                showReason
                agentId={props.agentId}
                onFollowupChange={props.onFollowupChange}
              />
            </div>
          ))}
        </div>
      ) : nextPayment !== null ? (
        /* Layer 2b: Calm next payment strip for up-to-date policies */
        <div className="mx-3.5 mb-2.5 flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-neutral-100 bg-neutral-50/80 px-3 py-2">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-sm font-semibold text-neutral-900 tabular-nums">
              {nextPayment.amountLabel}
            </span>
            <span className="text-xs text-neutral-600">
              {nextPayment.isAutoDebit || p.payment_channel === 'bank_debit'
                ? 'Próximo cobro automático'
                : 'Próximo pago'}
              {nextPayment.dateLabel === null ? '' : ` · ${nextPayment.dateLabel}`}
            </span>
          </div>
        </div>
      ) : null}

      {/* Layer 2c: Spacious review notes & possible cancellation notices (always visible) */}
      {hasNotices ? (
        <div className="mx-3.5 mb-2.5 space-y-1.5 rounded-lg border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950">
          {maybeCancelled ? (
            <p className="font-medium">
              ⚠ Posible cancelación registrada
              {p.cancel_ot !== null ? ` (${p.cancel_ot})` : ''}
              {p.cancel_date !== null ? ` · ${dateMx(p.cancel_date)}` : ''}
            </p>
          ) : null}
          {p.review_notes.length > 0 ? (
            <ul className="space-y-1">
              {p.review_notes.map((n) => (
                <li key={n} className="flex items-start gap-1.5">
                  <span aria-hidden className="shrink-0">
                    ⚠
                  </span>
                  <span>{n}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {/* Layer 3: Progressive disclosure footer */}
      <div className="flex items-center justify-between gap-3 border-t border-neutral-100 px-3.5 py-2 text-xs">
        {receiptHistory.length > 0 ? (
          <button
            type="button"
            aria-expanded={receiptsOpen}
            onClick={() => {
              setReceiptsOpen((open) => !open);
            }}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900"
          >
            <span aria-hidden>{receiptsOpen ? '▾' : '▸'}</span>
            <span>
              {receiptsOpen
                ? 'Ocultar recibos'
                : `Ver historial de recibos (${String(receiptHistory.length)})`}
            </span>
          </button>
        ) : (
          <span className="px-1.5 text-neutral-400">Sin recibos reportados</span>
        )}

        <button
          type="button"
          aria-expanded={editingOpen}
          aria-label={`${editingOpen ? 'Ocultar' : 'Editar'} datos de póliza ${p.insurer} ${number ?? ''}`.trim()}
          onClick={() => {
            setEditingOpen((open) => !open);
          }}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900"
        >
          <span>{editingOpen ? 'Ocultar datos' : 'Editar datos'}</span>
        </button>
      </div>

      {/* Expandable receipt history */}
      {receiptsOpen && receiptHistory.length > 0 ? (
        <div className="border-t border-neutral-100 bg-neutral-50/50 px-3.5 py-2.5">
          <p className="label-caps mb-1.5 font-medium text-neutral-400">
            Recibos reportados ({p.insurer})
          </p>
          <ul className="divide-y divide-neutral-100">
            {receiptHistory.map((r) => (
              <li
                key={r.key}
                className="flex items-center justify-between gap-2 py-1.5 text-xs tabular-nums"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${RECEIPT_BADGE_STYLE[r.kind]}`}
                  >
                    {r.badge}
                  </span>
                  <span className="text-neutral-700">{r.folioLabel}</span>
                  {r.dateLabel === null ? null : (
                    <span className="text-neutral-400">{r.dateLabel}</span>
                  )}
                </div>
                {r.amountLabel === null ? null : (
                  <span className="shrink-0 font-medium text-neutral-900">{r.amountLabel}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Expandable inline editing panel (100% of existing fields preserved) */}
      {editingOpen ? (
        <div className="space-y-1.5 rounded-b-lg border-t border-neutral-100 bg-neutral-50/40 px-3.5 py-3">
          {p.people.length === 0 ? null : (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-1 text-xs text-neutral-500">
              {p.people.map((x) => (
                <span key={`${x.contact_id}:${x.role}`} className="inline-flex items-center gap-1">
                  <GenderIcon gender={x.gender} />
                  <span>
                    {ROLE[x.role] ?? x.role}: {orText(x.name, 'sin nombre')}
                  </span>
                </span>
              ))}
            </div>
          )}
          <PortfolioFields
            entity="policy"
            sections={['Póliza', 'Pagos']}
            row={p}
            showAll
            more={
              <>
                <PortfolioKeyValues
                  title="Recibos"
                  value={Object.fromEntries(
                    excelReceipts.map((r, i) => [`Recibo ${String(i + 1)}`, receiptText(r)]),
                  )}
                />
                <PortfolioKeyValues title="Agente" value={p.agent_info} />
                <PortfolioKeyValues title="Más datos del Excel" value={p.extra} />
              </>
            }
          />
        </div>
      ) : null}
    </article>
  );
}

export function UnlinkedFollowupsSection(props: {
  readonly entries: readonly QueueEntry[];
  readonly contactId: string;
  readonly agentId?: string | undefined;
  readonly onFollowupChange: (patch: FollowupStatusPatch) => void;
  readonly onOpenWhatsApp?: (() => void) | undefined;
}): JSX.Element | null {
  if (props.entries.length === 0) return null;
  return (
    <section className="space-y-2 pt-2">
      <h3 className="label-caps font-medium text-neutral-400">Seguimientos sin póliza</h3>
      <div className="divide-y divide-neutral-100 rounded-lg border border-neutral-200/80 bg-white">
        {props.entries.map((entry) => (
          <div key={entry.item.itemKey} className="space-y-1.5 px-3.5 py-2.5">
            <PolicyFollowupItem
              entry={entry}
              fallbackContactId={props.contactId}
              showReason
              agentId={props.agentId}
              onFollowupChange={props.onFollowupChange}
            />
            {entry.item.category === 'bot' && props.onOpenWhatsApp !== undefined ? (
              <button
                type="button"
                onClick={props.onOpenWhatsApp}
                className="text-xs font-medium text-neutral-600 underline decoration-neutral-300 underline-offset-2 hover:text-neutral-900"
              >
                Abrir conversación de WhatsApp
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}

export function PortfolioDetails(props: {
  readonly portfolio: Portfolio;
  readonly queueEntries?: readonly QueueEntry[] | undefined;
  readonly agentId?: string | undefined;
  readonly onDone: () => void;
  readonly onFollowupChange?: ((patch: FollowupStatusPatch) => void) | undefined;
  readonly onOpenWhatsApp?: (() => void) | undefined;
}): JSX.Element {
  const { person, vehicles, policies } = props.portfolio;
  const today = mexicoToday();
  const carName = new Map(vehicles.map((v) => [v.id, vehicleLabel(v)]));
  const { byPolicyId, unlinked } = partitionClientFollowups(
    props.queueEntries ?? [],
    person.id,
    policies,
  );
  const noop = (): void => undefined;
  const onFollowupChange = props.onFollowupChange ?? noop;

  const ownPolicies = policies.filter((p) => contratanteOfOtherPerson(p, person.id) === null);
  const familyPolicies = policies.filter((p) => contratanteOfOtherPerson(p, person.id) !== null);

  return (
    <div className="space-y-4">
      {policies.length === 0 ? (
        <p className="rounded-lg border border-dashed border-neutral-200 px-4 py-6 text-center text-sm text-neutral-500">
          Sin pólizas registradas.
        </p>
      ) : (
        <>
          {ownPolicies.length > 0 ? (
            <div className="space-y-2.5">
              {ownPolicies.map((p) => (
                <PolicyRowItem
                  key={p.id}
                  policy={p}
                  personId={person.id}
                  carName={p.vehicle_id === null ? undefined : carName.get(p.vehicle_id)}
                  today={today}
                  followups={byPolicyId.get(p.id) ?? []}
                  agentId={props.agentId}
                  onFollowupChange={onFollowupChange}
                />
              ))}
            </div>
          ) : null}

          {familyPolicies.length > 0 ? (
            <section className="space-y-2 pt-1">
              <h3 className="label-caps font-medium text-neutral-400">Del grupo familiar</h3>
              <div className="space-y-2.5">
                {familyPolicies.map((p) => (
                  <PolicyRowItem
                    key={p.id}
                    policy={p}
                    personId={person.id}
                    carName={p.vehicle_id === null ? undefined : carName.get(p.vehicle_id)}
                    today={today}
                    followups={byPolicyId.get(p.id) ?? []}
                    agentId={props.agentId}
                    onFollowupChange={onFollowupChange}
                  />
                ))}
              </div>
            </section>
          ) : null}
        </>
      )}

      <AddForms
        portfolio={props.portfolio}
        only="policy"
        agentId={props.agentId}
        onDone={props.onDone}
      />

      <UnlinkedFollowupsSection
        entries={unlinked}
        contactId={person.id}
        agentId={props.agentId}
        onFollowupChange={onFollowupChange}
        onOpenWhatsApp={props.onOpenWhatsApp}
      />
    </div>
  );
}
