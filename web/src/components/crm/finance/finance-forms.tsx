'use client';

import { useRef, useState, useTransition, type SubmitEvent, type JSX, type ReactNode } from 'react';
import { savePolicyFinance } from '@/app/(app)/finanzas/actions';
import type { CommissionDeposit, FinanceReceipt } from '@/lib/crm/finance';

export interface FinanceFormContext {
  policy: string;
  viewAs: string | undefined;
  onSaved: () => void;
}

const control = 'w-full min-w-0 rounded-md border border-neutral-300 bg-white px-2 py-1.5 text-sm';
function Field({ label, children }: { label: string; children: ReactNode }): JSX.Element {
  return (
    <label className="grid min-w-0 gap-1 text-xs font-medium text-neutral-700">
      {label}
      {children}
    </label>
  );
}

function Entry({
  context,
  value,
  children,
  label,
  reset = false,
}: {
  context: FinanceFormContext;
  value: (fields: FormData, id: () => string) => unknown;
  children: ReactNode;
  label: string;
  reset?: boolean;
}): JSX.Element {
  const id = useRef<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    startTransition(async () => {
      try {
        const message = await savePolicyFinance({
          policy: context.policy,
          ...(context.viewAs === undefined ? {} : { viewAs: context.viewAs }),
          value: value(fields, () => (id.current ??= crypto.randomUUID())),
        });
        setError(message);
        if (message === null) {
          if (reset) form.reset();
          id.current = undefined;
          context.onSaved();
        }
      } catch {
        setError('No se pudo guardar. Intenta de nuevo.');
      }
    });
  }
  return (
    <form onSubmit={submit} className="space-y-2 py-2">
      <fieldset disabled={pending} className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3">
        {children}
        <button
          type="submit"
          className="self-end justify-self-start rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium hover:bg-neutral-100 disabled:opacity-50"
        >
          {pending ? 'Guardando…' : label}
        </button>
      </fieldset>
      {error === null ? null : (
        <p role="alert" className="text-sm text-red-800">
          {error}
        </p>
      )}
    </form>
  );
}

function AmountField({
  name,
  label,
  amount,
}: {
  name: 'amount' | 'paid';
  label: string;
  amount: number | undefined;
}): JSX.Element {
  return (
    <Field label={label}>
      <input
        className={control}
        name={name}
        type="number"
        min={name === 'paid' ? '0' : '0.01'}
        step="0.01"
        defaultValue={amount}
        required
      />
    </Field>
  );
}

export function ReceiptForm({
  context,
  receipt,
  next,
}: {
  context: FinanceFormContext;
  receipt?: FinanceReceipt;
  next: number;
}): JSX.Element {
  return (
    <Entry
      context={context}
      reset={receipt === undefined}
      label={receipt === undefined ? 'Agregar recibo' : 'Guardar recibo'}
      value={(fields, id) => ({
        kind: 'receipt',
        id: receipt?.id ?? id(),
        number: Number(fields.get('number')),
        amount: Number(fields.get('amount')),
        due_on: fields.get('due'),
        paid_amount: Number(fields.get('paid')),
        payment_method: fields.get('method'),
      })}
    >
      <Field label="Recibo">
        <input
          className={control}
          name="number"
          type="number"
          min="1"
          max="120"
          defaultValue={receipt?.number ?? next}
          required
        />
      </Field>
      <AmountField name="amount" label="Importe" amount={receipt?.amount} />
      <Field label="Vencimiento">
        <input className={control} name="due" type="date" defaultValue={receipt?.due_on} required />
      </Field>
      <AmountField name="paid" label="Importe pagado" amount={receipt?.paid_amount ?? 0} />
      <Field label="Forma de pago">
        <input
          className={control}
          name="method"
          maxLength={60}
          defaultValue={receipt?.payment_method ?? ''}
        />
      </Field>
    </Entry>
  );
}

export function DepositForm({
  context,
  deposit,
}: {
  context: FinanceFormContext;
  deposit?: CommissionDeposit;
}): JSX.Element {
  return (
    <Entry
      context={context}
      reset={deposit === undefined}
      label={deposit === undefined ? 'Agregar abono' : 'Guardar abono'}
      value={(fields, id) => ({
        kind: 'deposit',
        id: deposit?.id ?? id(),
        amount: Number(fields.get('amount')),
        deposited_on: fields.get('date'),
      })}
    >
      <Field label="Importe">
        <input
          className={control}
          name="amount"
          type="number"
          min="0.01"
          step="0.01"
          defaultValue={deposit?.amount}
          required
        />
      </Field>
      <Field label="Fecha de depósito">
        <input
          className={control}
          name="date"
          type="date"
          defaultValue={deposit?.deposited_on}
          required
        />
      </Field>
    </Entry>
  );
}

export function ForecastForm({
  context,
  date,
}: {
  context: FinanceFormContext;
  date: string | null;
}): JSX.Element {
  return (
    <Entry
      context={context}
      label="Guardar fecha"
      value={(fields) => {
        const date = fields.get('date');
        return { kind: 'forecast', date: date === '' ? null : date };
      }}
    >
      <Field label="Fecha prevista">
        <input className={control} name="date" type="date" defaultValue={date ?? ''} />
      </Field>
    </Entry>
  );
}
