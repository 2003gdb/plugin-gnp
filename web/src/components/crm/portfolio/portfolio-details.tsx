'use client';

// "Pólizas" tab inside the client drawer: clean 3-layer policy cards with insurer/ramo/number/copy,
// carrier-derived Estado, receipt history in the payment area and inline policy details.
import { useEffect, useId, useRef, type JSX } from 'react';
import { classifyPolicy, mexicoToday } from '@/lib/crm/carrier-status';
import { formatPolicyNumber } from '@/lib/crm/policy-number';
import {
  orText,
  type ClientDocumentView,
  type PolicyView,
  type Portfolio,
} from '@/lib/crm/portfolio-types';
import { LINES } from '@/types';
import { AttentionInfo } from '../attention-v2/attention-info';
import {
  originalReasonLabel,
  type FollowupStatusPatch,
  type QueueEntry,
} from '../attention-v2/helpers';
import type { UndoToastController } from '../attention-v2/undo-toast';
import { useContactEditing } from '../contact-editing';
import { Pill } from '../avatar';
import { CopyPolicyButton } from '../copy-policy-button';
import { InsurerTag } from '../insurer-badge';
import { LineIcon } from '../line-badge';
import {
  policyStateInfo,
  policyStatePill,
  REJECTED_PAYMENT_LABEL,
  type PolicyStateInput,
} from '../policy-state-pill';
import { AddPolicy } from './add-policy';
import { PolicyDetailsForm } from './policy-details-form';
import { PolicyFollowupItem } from './policy-followup-control';
import { cancelledPolicyPriority, partitionClientFollowups } from './policy-followups';
import { formatShortDateMx, nextUpcomingReceipt, paymentSummaryLabel } from './policy-receipts';
import { policyReviewNotes } from './policy-review-notes';
import { vehicleLabel } from './section';

const ROLE: Record<string, string> = {
  contratante: 'Contratante',
  conductor: 'Conductor',
  asegurado: 'Asegurado',
  beneficiario: 'Beneficiario',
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
  readonly focused?: boolean | undefined;
  readonly openCancellation?: boolean | undefined;
  readonly carName: string | undefined;
  readonly today: string;
  readonly followups: readonly QueueEntry[];
  readonly documents: readonly ClientDocumentView[];
  readonly agentId: string | undefined;
  readonly onFollowupChange: (patch: FollowupStatusPatch) => void;
  readonly showToast: UndoToastController['show'];
}): JSX.Element {
  const p = props.policy;
  const cardRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (props.focused === true) cardRef.current?.scrollIntoView({ block: 'start' });
  }, [props.focused]);
  const number = p.policy_number === null ? null : formatPolicyNumber(p.policy_number);
  const stateInput = resolvePolicyStateInput(p, props.today);
  const state = policyStatePill(stateInput);
  const stateInfo = policyStateInfo(stateInput);
  const cancelled = stateInput.state === 'cancelada';
  const stateLabel = state.label === 'Rechazo' ? REJECTED_PAYMENT_LABEL : state.label;
  const reviewId = useId();
  const reviewNotes = policyReviewNotes(p.review_notes, cancelled);
  const otherHolder = contratanteOfOtherPerson(p, props.personId);
  const ramo = lineLabel(p.line, p.vehicle_id !== null);
  const lineKey = p.line ?? (p.vehicle_id !== null ? 'autos' : null);
  const car = props.carName?.trim() ?? '';
  const paymentSummary = paymentSummaryLabel(p.payment_channel, p.payment_frequency);
  const nextPayment = !cancelled && !p.cancelled ? nextUpcomingReceipt(p.carrier_receipts) : null;
  const hasFollowups = props.followups.length > 0;

  return (
    <article ref={cardRef} className="scroll-mt-3 rounded-lg border border-neutral-200/80 bg-white">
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
          <AttentionInfo label={stateLabel} text={stateInfo} align="right">
            <Pill tone={state.tone}>{stateLabel}</Pill>
          </AttentionInfo>
        </div>
      </div>

      {hasFollowups || nextPayment !== null ? (
        <div
          className={
            hasFollowups
              ? 'border-t border-neutral-200/70 bg-white'
              : 'mx-3.5 mb-2.5 overflow-hidden rounded-lg border border-neutral-100 bg-neutral-50/70'
          }
        >
          {hasFollowups ? (
            <div className="px-3.5 py-2.5">
              {props.followups.map((entry) => (
                <div
                  key={entry.item.itemKey}
                  className="not-first:mt-2 not-first:border-t not-first:border-neutral-100 not-first:pt-2"
                >
                  <PolicyFollowupItem
                    entry={entry}
                    fallbackContactId={props.personId}
                    direct
                    showToast={props.showToast}
                    showReason={
                      entry.item.shortTag !== state.label &&
                      originalReasonLabel(entry.item) !== state.label
                    }
                    agentId={props.agentId}
                    onFollowupChange={props.onFollowupChange}
                  />
                </div>
              ))}
            </div>
          ) : nextPayment !== null ? (
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-3 py-2">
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
          ) : null}
        </div>
      ) : null}

      {/* Closed tabs; each opens its own panel (100% of existing fields preserved) */}
      <PolicyDetailsForm
        policy={p}
        openCancellation={props.openCancellation}
        cancelled={cancelled}
        reviewId={reviewId}
        reviewNotes={reviewNotes}
        documents={props.documents}
        agentId={props.agentId}
        people={
          p.people.length === 0 ? null : (
            <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 border-t border-neutral-200/70 px-2 pt-2.5 @min-[28rem]:grid-cols-2">
              {p.people.map((person) => (
                <div key={`${person.contact_id}:${person.role}`} className="min-w-0 space-y-0.5">
                  <dt className="text-xs font-medium text-neutral-600">
                    {ROLE[person.role] ?? person.role}
                  </dt>
                  <dd className="wrap-break-word text-sm text-neutral-900">
                    {orText(person.name, 'Sin nombre')}
                  </dd>
                </div>
              ))}
            </dl>
          )
        }
      />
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
  readonly policyTarget?:
    { id: string | null; number: string | null; cancellation: boolean } | undefined;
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

  const { showToast } = useContactEditing();
  const ownPolicies: PolicyView[] = [];
  const familyPolicies: PolicyView[] = [];
  const cancelledPolicies: PolicyView[] = [];
  for (const policy of policies) {
    if (resolvePolicyStateInput(policy, today).state === 'cancelada') {
      cancelledPolicies.push(policy);
    } else if (contratanteOfOtherPerson(policy, person.id) !== null) {
      familyPolicies.push(policy);
    } else {
      ownPolicies.push(policy);
    }
  }
  cancelledPolicies.sort(
    (a, b) =>
      cancelledPolicyPriority(a, byPolicyId.get(a.id) ?? []) -
      cancelledPolicyPriority(b, byPolicyId.get(b.id) ?? []),
  );

  function renderPolicy(policy: PolicyView): JSX.Element {
    return (
      <PolicyRowItem
        key={policy.id}
        policy={policy}
        personId={person.id}
        focused={
          props.policyTarget !== undefined &&
          (props.policyTarget.id === policy.id ||
            (props.policyTarget.id === null && props.policyTarget.number === policy.policy_number))
        }
        openCancellation={
          props.policyTarget?.cancellation === true &&
          (props.policyTarget.id === policy.id ||
            (props.policyTarget.id === null && props.policyTarget.number === policy.policy_number))
        }
        carName={policy.vehicle_id === null ? undefined : carName.get(policy.vehicle_id)}
        today={today}
        followups={byPolicyId.get(policy.id) ?? []}
        documents={(props.portfolio.documents ?? []).filter((doc) => doc.policy_id === policy.id)}
        agentId={props.agentId}
        onFollowupChange={onFollowupChange}
        showToast={showToast}
      />
    );
  }

  return (
    <div className="space-y-4">
      {policies.length === 0 ? (
        <p className="rounded-lg border border-dashed border-neutral-200 px-4 py-6 text-center text-sm text-neutral-500">
          Sin pólizas registradas.
        </p>
      ) : (
        <>
          {ownPolicies.length > 0 ? (
            <div className="space-y-2.5">{ownPolicies.map(renderPolicy)}</div>
          ) : null}

          {familyPolicies.length > 0 ? (
            <section className="space-y-2 pt-1">
              <h3 className="label-caps font-medium text-neutral-500">Del grupo familiar</h3>
              <div className="space-y-2.5">{familyPolicies.map(renderPolicy)}</div>
            </section>
          ) : null}

          {cancelledPolicies.length > 0 ? (
            <section className="space-y-2 pt-1">
              <h3 className="label-caps font-medium text-neutral-500">Canceladas</h3>
              <div className="space-y-2.5">{cancelledPolicies.map(renderPolicy)}</div>
            </section>
          ) : null}
        </>
      )}

      <AddPolicy portfolio={props.portfolio} agentId={props.agentId} onDone={props.onDone} />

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
