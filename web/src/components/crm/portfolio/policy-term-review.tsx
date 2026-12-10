'use client';

import { useState, useTransition, type JSX, type SubmitEvent } from 'react';
import {
  confirmPolicyTermAction,
  type PolicyTermResult,
} from '@/app/(app)/clientes/policy-term-actions';
import type { PolicyView } from '@/lib/crm/portfolio-types';
import { useContactEditing } from '../contact-editing';

function ReviewStatus({
  result,
  linked,
}: {
  result: PolicyTermResult | undefined;
  linked: boolean;
}): JSX.Element | null {
  if (result === undefined) return null;
  return result.ok ? (
    <p role="status" className="text-sm text-emerald-800">
      {linked ? 'Vigencia confirmada y póliza vinculada al expediente.' : 'Vigencia confirmada.'}
    </p>
  ) : (
    <p role="alert" className="text-sm text-red-800">
      {result.error}
    </p>
  );
}

type ReviewedPolicy = Pick<PolicyView, 'id' | 'updated_at'>;

export function PolicyTermReview(props: {
  policy: ReviewedPolicy;
  agentId: string | undefined;
}): JSX.Element | null {
  const { readOnly, blocked } = useContactEditing();
  if (readOnly) return null;
  return <PolicyTermReviewForm {...props} disabled={blocked} />;
}

interface PolicyTermReviewFormProps {
  readonly policy: ReviewedPolicy;
  readonly agentId?: string | undefined;
  readonly conversationId?: string | undefined;
  readonly disabled?: boolean;
}

export function PolicyTermReviewForm(props: PolicyTermReviewFormProps): JSX.Element {
  const [result, setResult] = useState<PolicyTermResult>();
  const [pending, startTransition] = useTransition();
  const linked = props.conversationId !== undefined;
  const disabled = props.disabled === true;
  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (pending || disabled) return;
    const review = new FormData(event.currentTarget);
    review.set('policyId', props.policy.id);
    review.set('expectedUpdatedAt', props.policy.updated_at);
    if (props.agentId !== undefined) review.set('agentId', props.agentId);
    if (props.conversationId !== undefined) review.set('conversationId', props.conversationId);
    setResult(undefined);
    startTransition(async () => {
      try {
        setResult(await confirmPolicyTermAction(review));
      } catch {
        setResult({ ok: false, error: 'No se pudo guardar la confirmación. Intenta de nuevo.' });
      }
    });
  }
  return (
    <form className="space-y-2 border-t border-neutral-200 pt-3" onSubmit={submit}>
      <fieldset
        className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
        disabled={disabled || pending}
      >
        <label className="grid min-w-0 gap-1 text-xs font-medium text-neutral-700">
          Referencia del documento de emisión
          <input
            type="text"
            name="evidenceRef"
            required
            maxLength={256}
            className="w-full min-w-0 rounded-md border border-neutral-300 bg-white px-2 py-1.5 text-sm"
            onChange={() => {
              setResult(undefined);
            }}
          />
        </label>
        <button
          type="submit"
          className="press justify-self-start rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium hover:bg-neutral-100 disabled:opacity-50"
        >
          {pending
            ? 'Confirmando…'
            : linked
              ? 'Confirmar vigencia y vincular al expediente'
              : 'Confirmar vigencia'}
        </button>
      </fieldset>
      <ReviewStatus result={result} linked={linked} />
    </form>
  );
}
