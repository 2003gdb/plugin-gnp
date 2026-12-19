'use client';

// One policy card of the Pólizas tab: insurer, ramo, number and state on top, then the policy's
// follow-ups or its next payment, then the closed detail tabs.
import { useEffect, useId, useRef, type JSX } from 'react';
import { formatPolicyNumber } from '@/lib/crm/policy-number';
import { INSURED_LINES } from '@/lib/crm/policy-lines';
import { orText, type ClientDocumentView, type PolicyView } from '@/lib/crm/portfolio-types';
import { AttentionInfo } from '../attention-v2/attention-info';
import {
  originalReasonLabel,
  type FollowupStatusPatch,
  type QueueEntry,
} from '../attention-v2/helpers';
import type { UndoToastController } from '../attention-v2/undo-toast';
import { Pill } from '../avatar';
import { CopyPolicyButton } from '../copy-policy-button';
import { InsurerTag } from '../insurer-badge';
import { LineIcon } from '../line-badge';
import { policyStateInfo, policyStatePill, REJECTED_PAYMENT_LABEL } from '../policy-state-pill';
import { GenderIcon } from './gender-icon';
import { FIELD_GRID } from '../controls/form-section';
import { PolicyDetailsForm } from './policy-details-form';
import { PolicyFollowupItem } from './policy-followup-control';
import {
  contratanteOfOtherPerson,
  insuredOf,
  policyHeading,
  resolvePolicyStateInput,
} from './policy-grouping';
import { PolicyInsuredPicker, type InsuredOption } from './policy-insured-picker';
import { formatShortDateMx, nextUpcomingReceipt, paymentSummaryLabel } from './policy-receipts';
import { policyReviewNotes } from './policy-review-notes';

const ROLE: Record<string, string> = {
  contratante: 'Contratante',
  conductor: 'Conductor',
  asegurado: 'Asegurado',
  beneficiario: 'Beneficiario',
};

const dateMx = (iso: string | null): string => formatShortDateMx(iso) ?? '—';

export function PolicyCard(props: {
  readonly policy: PolicyView;
  readonly personId: string;
  readonly focused?: boolean | undefined;
  readonly openCancellation?: boolean | undefined;
  /** "VW Jetta" for the policy's car; null when the model is unclear. */
  readonly carModel: string | null | undefined;
  /** The car's full details ("VW JETTA TRENDLINE L5 2.5 STD · 2018 · ABC123"), shown in the Póliza tab. */
  readonly carDetails: string | undefined;
  /** The client and their family, to pick who a Vida or Gastos médicos policy covers. */
  readonly insuredOptions: readonly InsuredOption[];
  readonly onPeopleChange: () => void;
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
  const state = policyStatePill(stateInput, !p.cancelled);
  const stateInfo = policyStateInfo(stateInput);
  const cancelled = stateInput.state === 'cancelada';
  const namesState = (label: string): boolean =>
    label === state.label || (cancelled && label === 'Cancelada');
  const stateLabel = state.label === 'Rechazo' ? REJECTED_PAYMENT_LABEL : state.label;
  const reviewId = useId();
  const reviewNotes = policyReviewNotes(p.review_notes, cancelled);
  const otherHolder = contratanteOfOtherPerson(p, props.personId);
  const heading = policyHeading(p, props.personId, props.carModel);
  const lineKey = p.line ?? (p.vehicle_id !== null ? 'autos' : null);
  const carDetails = props.carDetails?.trim() ?? '';
  const picksInsured = p.line !== null && INSURED_LINES.has(p.line);
  // With the picker, the covered person shows there and not again in the list of roles.
  const listedPeople = picksInsured ? p.people.filter((x) => x.role !== 'asegurado') : p.people;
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
              {heading}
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
                      !namesState(entry.item.shortTag) &&
                      !namesState(originalReasonLabel(entry.item))
                    }
                    agentId={props.agentId}
                    policyUpdatedAt={p.updated_at}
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
          <>
            {picksInsured ? (
              <div className={`mt-3 border-t border-neutral-200/70 pt-2.5 ${FIELD_GRID}`}>
                <PolicyInsuredPicker
                  policyId={p.id}
                  current={insuredOf(p)?.contact_id ?? null}
                  people={props.insuredOptions}
                  agentId={props.agentId}
                  onSaved={props.onPeopleChange}
                />
              </div>
            ) : null}
            {listedPeople.length === 0 && carDetails === '' ? null : (
              <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 border-t border-neutral-200/70 px-2 pt-2.5 @min-[28rem]:grid-cols-2">
                {carDetails === '' ? null : (
                  <div className="col-span-full min-w-0 space-y-0.5">
                    <dt className="text-xs font-medium text-neutral-600">Auto</dt>
                    <dd className="wrap-break-word text-sm text-neutral-900">{carDetails}</dd>
                  </div>
                )}
                {listedPeople.map((person) => (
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
            )}
          </>
        }
      />
    </article>
  );
}
