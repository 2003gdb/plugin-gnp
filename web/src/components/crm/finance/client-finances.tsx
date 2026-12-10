'use client';

import { useEffect, useState, type JSX } from 'react';
import { loadPolicyFinances } from '@/app/(app)/finanzas/actions';
import {
  commissionSummary,
  financeGroups,
  financeToday,
  moneyText,
  paymentSummary,
  type CommissionDeposit,
  type FinancePolicy,
  type FinanceReceipt,
} from '@/lib/crm/finance';
import type { FinanceData } from '@/lib/crm/finance-data';
import { formatPolicyNumber } from '@/lib/crm/policy-number';
import { DepositForm, ForecastForm, ReceiptForm, type FinanceFormContext } from './finance-forms';

export function ClientFinances({
  active,
  policies,
  viewAs,
}: {
  active: boolean;
  policies: readonly { id: string }[];
  viewAs: string | undefined;
}): JSX.Element | null {
  const key = policies.map(({ id }) => id).join(',');
  const [opened, setOpened] = useState(false);
  if (active && !opened) setOpened(true);
  if (!opened) return null;
  if (key === '') return <p className="py-4 text-sm text-neutral-600">Sin pólizas</p>;
  return <FinancePolicies key={key} ids={key} viewAs={viewAs} />;
}

function FinancePolicies({
  ids,
  viewAs,
}: {
  ids: string;
  viewAs: string | undefined;
}): JSX.Element {
  const [data, setData] = useState<FinanceData | null>(null);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const reload = () => {
    setRevision((previous) => previous + 1);
  };

  useEffect(() => {
    let current = true;
    void loadPolicyFinances(ids.split(','), viewAs).then(
      (result) => {
        if (current) {
          setData(result);
          setFailed(false);
        }
      },
      () => {
        if (current) setFailed(true);
      },
    );
    return () => {
      current = false;
    };
  }, [ids, viewAs, revision]);

  if (failed)
    return (
      <button type="button" onClick={reload} className="py-4 text-sm underline">
        Volver a cargar Finanzas
      </button>
    );
  if (data === null)
    return (
      <p role="status" className="py-4 text-sm text-neutral-600">
        Cargando Finanzas…
      </p>
    );
  const receipts = financeGroups(data.receipts);
  const deposits = financeGroups(data.deposits);
  return (
    <div className="space-y-2 py-3">
      {data.policies.map((policy) => (
        <PolicyFinances
          key={policy.id}
          policy={policy}
          context={{ policy: policy.id, viewAs, onSaved: reload }}
          receipts={receipts.get(policy.id) ?? []}
          deposits={deposits.get(policy.id) ?? []}
        />
      ))}
    </div>
  );
}

function PolicyFinances({
  policy,
  context,
  receipts,
  deposits,
}: {
  policy: FinancePolicy;
  context: FinanceFormContext;
  receipts: FinanceReceipt[];
  deposits: CommissionDeposit[];
}): JSX.Element {
  const payment = paymentSummary(policy, receipts, financeToday());
  const commission = commissionSummary(policy, deposits);
  return (
    <details className="rounded-lg border border-neutral-200">
      <summary className="cursor-pointer px-3 py-2.5 text-sm">
        <strong className="font-medium">
          {policy.insurer}{' '}
          {policy.policy_number === null ? null : formatPolicyNumber(policy.policy_number)}
        </strong>
        <span className="ml-2 text-neutral-600">
          {policy.cancelled ? 'Cancelada' : payment.status} · {moneyText(policy.total_premium)}
        </span>
      </summary>
      <div className="space-y-4 border-t border-neutral-200 px-3 py-3 text-sm">
        <ReceiptList context={context} receipts={receipts} balance={payment.balance} />
        <section className="space-y-2 border-t border-neutral-200 pt-3">
          <h3 className="font-semibold">Comisión · {moneyText(policy.commission)}</h3>
          <p className="text-neutral-700">
            {commission.undated
              ? 'Cobrada, sin fecha'
              : `Cobrada ${moneyText(commission.collected)}`}{' '}
            · Pendiente {moneyText(commission.outstanding)}
          </p>
          <ForecastForm
            key={policy.commission_expected_on}
            context={context}
            date={policy.commission_expected_on}
          />
          {deposits.map((deposit) => (
            <details key={deposit.id}>
              <summary className="cursor-pointer">
                {deposit.deposited_on} · {moneyText(deposit.amount)}
              </summary>
              <DepositForm key={JSON.stringify(deposit)} context={context} deposit={deposit} />
            </details>
          ))}
          <details>
            <summary className="cursor-pointer font-medium">Agregar abono</summary>
            <DepositForm key={deposits.length} context={context} />
          </details>
        </section>
      </div>
    </details>
  );
}

function ReceiptList({
  context,
  receipts,
  balance,
}: {
  context: FinanceFormContext;
  receipts: FinanceReceipt[];
  balance: number | null;
}): JSX.Element {
  const sorted = [...receipts].sort((a, b) => a.number - b.number);
  const next = sorted.length === 0 ? 1 : Math.max(...sorted.map(({ number }) => number)) + 1;
  return (
    <section className="space-y-2">
      <h3 className="font-semibold">Recibos · Saldo {moneyText(balance)}</h3>
      {sorted.map((receipt) => (
        <details key={receipt.id}>
          <summary className="cursor-pointer">
            {receipt.number} · {receipt.due_on} · {moneyText(receipt.paid_amount)} /{' '}
            {moneyText(receipt.amount)}
            {receipt.payment_method === null ? null : ` · ${receipt.payment_method}`}
          </summary>
          <ReceiptForm
            key={JSON.stringify(receipt)}
            context={context}
            receipt={receipt}
            next={next}
          />
        </details>
      ))}
      <details>
        <summary className="cursor-pointer font-medium">Agregar recibo</summary>
        <ReceiptForm key={next} context={context} next={Math.min(next, 120)} />
      </details>
    </section>
  );
}
