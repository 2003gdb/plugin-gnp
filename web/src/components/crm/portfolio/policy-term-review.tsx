'use client';

import { useState, useTransition, type JSX, type SubmitEvent } from 'react';
import {
  confirmPolicyTermAction,
  type PolicyTermResult,
} from '@/app/(app)/clientes/policy-term-actions';
import type { PolicyView } from '@/lib/crm/portfolio-types';
import { useContactEditing } from '../contact-editing';

function ReviewStatus({ result }: { result: PolicyTermResult | undefined }): JSX.Element | null {
  if (result === undefined) return null;
  return result.ok ? (
    <p role="status" className="text-sm text-emerald-800">
      Vigencia confirmada.
    </p>
  ) : (
    <p role="alert" className="text-sm text-red-800">
      {result.error}
    </p>
  );
}

export function PolicyTermReview(props: {
  policy: Pick<PolicyView, 'id' | 'updated_at'>;
  agentId: string | undefined;
}): JSX.Element | null {
  const { readOnly, blocked } = useContactEditing();
  const [result, setResult] = useState<PolicyTermResult>();
  const [pending, startTransition] = useTransition();
  if (readOnly) return null;
  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (pending || blocked) return;
    const review = new FormData(event.currentTarget);
    review.set('policyId', props.policy.id);
    review.set('expectedUpdatedAt', props.policy.updated_at);
    if (props.agentId !== undefined) review.set('agentId', props.agentId);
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
        disabled={blocked || pending}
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
          {pending ? 'Confirmando…' : 'Confirmar vigencia'}
        </button>
      </fieldset>
      <ReviewStatus result={result} />
    </form>
  );
}
