'use client';

import { useState, useTransition } from 'react';
import type { JSX } from 'react';
import {
  addQuoteAction,
  winQuoteAction,
  type ActionResult,
} from '@/app/(app)/clientes/portfolio-actions';
import { showValue } from '@/lib/crm/portfolio-fields';
import type { Portfolio, QuoteView } from '@/lib/crm/portfolio-types';
import { QUOTE_FIELDS, QUOTE_STATUSES } from '@/lib/crm/quote-fields';
import { useContactEditing } from '../contact-editing';
import { ChevronIcon, PlusIcon, PolicyIcon } from '../icons';
import { SelectProp } from '../props';
import { useSaving } from '../save-status';
import { FieldRow } from './edit-field';

interface QuoteProps {
  agentId?: string | undefined;
  onDone: () => void;
  carNames: ReadonlyMap<string, string>;
}

function useQuoteAction(onDone: () => void) {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const run = (action: () => Promise<ActionResult>, afterSave = onDone): void => {
    setError(undefined);
    start(async () => {
      try {
        const result = await action();
        if (result.ok) afterSave();
        else setError(result.error);
      } catch {
        setError('No se pudo guardar. Intenta de nuevo.');
      }
    });
  };
  return { run, error, pending };
}

const QUOTE_DETAILS = QUOTE_FIELDS.filter(
  ({ field }) => field !== 'vehicle_id' && field !== 'status',
);
const CHIP_STYLE: Record<string, string> = {
  cotizando: 'bg-sky-50 text-sky-800',
  cotizada: 'bg-violet-50 text-violet-800',
  ganada: 'bg-emerald-50 text-emerald-800',
  perdida: 'bg-neutral-200 text-neutral-800',
};

function QuoteFields({
  quote,
  carNames,
  disabled,
}: Pick<QuoteProps, 'carNames'> & { quote: QuoteView; disabled: boolean }): JSX.Element {
  const editing = useContactEditing();
  const target = { entity: 'quote', id: quote.id, updatedAt: quote.updated_at } as const;
  const cars = [...carNames].map(([value, label]) => ({
    value,
    label: label === '' ? 'Auto sin datos' : label,
  }));
  if (quote.status === 'ganada') {
    return (
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {QUOTE_DETAILS.map((def) => {
          const text = showValue(def, quote[def.field]);
          return (
            <div key={def.field}>
              <dt className="text-xs text-neutral-500">{def.label}</dt>
              <dd className="whitespace-pre-wrap wrap-anywhere">{text === '' ? '—' : text}</dd>
            </div>
          );
        })}
      </dl>
    );
  }
  return (
    <>
      <SelectProp
        label="Auto"
        value={quote.vehicle_id ?? ''}
        options={[{ value: '', label: '—' }, ...cars]}
        disabled={disabled || editing.blocked}
        commit={(value) => editing.saveRow(target, 'vehicle_id', value)}
      />
      {QUOTE_DETAILS.map((def) => (
        <FieldRow key={def.field} def={def} value={quote[def.field]} target={target} />
      ))}
    </>
  );
}

type QuoteStatus = (typeof QUOTE_STATUSES)[number][0];

function QuoteStatusChips({
  current,
  disabled,
  onPick,
}: {
  current: string;
  disabled: boolean;
  onPick: (status: QuoteStatus) => void;
}): JSX.Element {
  return (
    <div role="group" aria-label="Estado de cotización" className="flex flex-wrap gap-1">
      {QUOTE_STATUSES.map(([status, label]) => (
        <button
          key={status}
          type="button"
          aria-pressed={status === current}
          disabled={disabled}
          onClick={() => {
            onPick(status);
          }}
          className={`press min-h-10 rounded-full px-3 text-xs font-medium disabled:opacity-50 ${status === current ? (CHIP_STYLE[status] ?? '') : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function QuoteSummary({ quote }: { quote: QuoteView }): JSX.Element {
  return (
    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-3 py-2 text-sm font-medium">
      <span className="min-w-0 flex-1 break-words">
        {quote.insurer ?? 'Cotización'}
        {quote.package === null ? '' : ` · ${quote.package}`}
      </span>
      <span
        className={`rounded-full px-2 py-0.5 text-xs ${CHIP_STYLE[quote.status] ?? 'bg-neutral-100'}`}
      >
        {QUOTE_STATUSES.find(([status]) => status === quote.status)?.[1] ?? 'Cotización'}
      </span>
      <span aria-hidden="true" className="text-neutral-500 group-open:rotate-90">
        <ChevronIcon />
      </span>
    </summary>
  );
}

function QuoteCard({
  quote,
  agentId,
  carNames,
  onDone,
  initiallyOpen,
}: QuoteProps & { quote: QuoteView; initiallyOpen: boolean }): JSX.Element {
  const editing = useContactEditing();
  const action = useQuoteAction(onDone);
  const saving = useSaving();
  const [open, setOpen] = useState(initiallyOpen);
  const target = { entity: 'quote', id: quote.id, updatedAt: quote.updated_at } as const;
  const choose = (status: QuoteStatus): void => {
    if (status === quote.status || quote.status === 'ganada') return;
    if (status === 'ganada') {
      action.run(() =>
        winQuoteAction({ quoteId: quote.id, ...(agentId === undefined ? {} : { agentId }) }),
      );
      return;
    }
    action.run(
      () => editing.saveRow(target, 'status', status),
      () => undefined,
    );
  };
  return (
    <details
      open={open}
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
      }}
      className="group rounded-lg border border-neutral-200 bg-white"
    >
      <QuoteSummary quote={quote} />
      <div className="space-y-3 border-t border-neutral-100 p-3">
        {quote.status === 'ganada' ? null : (
          <QuoteStatusChips
            current={quote.status}
            disabled={action.pending || editing.blocked || saving}
            onPick={choose}
          />
        )}
        {action.error === undefined ? null : (
          <p role="alert" className="text-sm text-red-700">
            {action.error}
          </p>
        )}
        <fieldset disabled={action.pending}>
          <QuoteFields quote={quote} carNames={carNames} disabled={action.pending} />
        </fieldset>
      </div>
    </details>
  );
}

export function QuotesSection({
  portfolio,
  ...props
}: QuoteProps & { portfolio: Portfolio }): JSX.Element {
  const action = useQuoteAction(props.onDone);
  const add = (): void => {
    const { agentId } = props;
    action.run(() =>
      addQuoteAction({
        contactId: portfolio.person.id,
        ...(agentId === undefined ? {} : { agentId }),
      }),
    );
  };
  return (
    <section className="space-y-2 rounded-xl bg-neutral-50 px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <PolicyIcon /> Cotizaciones
        </h3>
        <button
          type="button"
          onClick={add}
          disabled={action.pending}
          className="press inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm text-neutral-700 hover:bg-neutral-200 disabled:opacity-50"
        >
          <PlusIcon /> {action.pending ? 'Agregando…' : 'Cotización'}
        </button>
      </div>
      {action.error === undefined ? null : (
        <p role="alert" className="text-sm text-red-700">
          {action.error}
        </p>
      )}
      {portfolio.quotes.map((quote, index) => (
        <QuoteCard
          key={quote.id}
          quote={quote}
          initiallyOpen={index === 0 && quote.status === 'cotizando'}
          {...props}
        />
      ))}
    </section>
  );
}
