import Link from 'next/link';
import type { JSX } from 'react';
import { financeData } from '@/lib/crm/finance-data';
import { financeClientLinks } from '@/lib/crm/finance-links';
import {
  financeReport,
  financeToday,
  moneyText,
  type FinancePolicy,
  type FinanceReport,
} from '@/lib/crm/finance';

export async function FinancePage({
  agent,
  base,
  filter,
}: {
  agent: string;
  base: string;
  filter: string | string[] | undefined;
}): Promise<JSX.Element> {
  const today = financeToday();
  const month =
    typeof filter === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/u.test(filter)
      ? filter
      : today.slice(0, 7);
  const report = financeReport(await financeData(agent), month, today);
  const { totals, pending, unconfirmed, renewals } = report;
  const ids = [
    ...new Set([
      ...[...pending, ...unconfirmed].map(({ policy }) => policy.id),
      ...renewals.map(({ id }) => id),
    ]),
  ];
  const clients = await financeClientLinks(agent, ids);
  const link = (policy: FinancePolicy) => {
    const client = clients.get(policy.id);
    return client === undefined ? null : `${base}/clientes?cliente=${client}&tab=finanzas`;
  };
  return (
    <main className="space-y-6 px-5 py-6 sm:px-8">
      <MonthFilter base={base} month={month} />
      <Metrics month={month} totals={totals} />
      <PaymentTables report={report} link={link} />
      <FinanceTable
        title="Próximas renovaciones"
        headers={['Póliza', 'Fin de vigencia', 'Prima total']}
        rows={renewals.map((policy) => ({
          policy,
          href: link(policy),
          cells: [policy.end_on ?? '—', moneyText(policy.total_premium)],
        }))}
      />
    </main>
  );
}

function PaymentTables({
  report,
  link,
}: {
  report: FinanceReport;
  link: (policy: FinancePolicy) => string | null;
}): JSX.Element {
  const { pending, unconfirmed } = report;
  return (
    <>
      <FinanceTable
        title="Pagos pendientes"
        headers={['Póliza', 'Vencimiento', 'Estado', 'Saldo']}
        rows={pending.map(({ policy, balance, status, due }) => ({
          policy,
          href: link(policy),
          cells: [due ?? '—', status, moneyText(balance)],
        }))}
      />
      {unconfirmed.length === 0 ? null : (
        <details>
          <summary className="cursor-pointer text-sm font-medium">
            Saldos sin confirmar · {unconfirmed.length}
          </summary>
          <div className="mt-2">
            <FinanceTable
              title="Saldos sin confirmar"
              headers={['Póliza', 'Estado']}
              rows={unconfirmed.map(({ policy, status }) => ({
                policy,
                href: link(policy),
                cells: [status],
              }))}
            />
          </div>
        </details>
      )}
    </>
  );
}

function MonthFilter({ base, month }: { base: string; month: string }): JSX.Element {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">Finanzas</h1>
      <form action={`${base}/finanzas`} className="flex items-end gap-2">
        <label className="grid gap-1 text-sm font-medium">
          Mes
          <input
            type="month"
            name="mes"
            defaultValue={month}
            className="rounded-md border border-neutral-300 px-2 py-1.5"
            required
          />
        </label>
        <button className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium hover:bg-neutral-100">
          Ver
        </button>
      </form>
    </header>
  );
}

function Metrics({
  month,
  totals,
}: {
  month: string;
  totals: ReturnType<typeof financeReport>['totals'];
}): JSX.Element {
  const date = new Date(`${month}-01T00:00:00Z`);
  const title = new Intl.DateTimeFormat('es-MX', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
  const sections = [
    {
      title,
      rows: [
        ['Primas intermediadas', totals.premiums],
        ['Comisiones cobradas', totals.commissionCollected],
        ['Previsión de ingresos', totals.forecast],
      ] as const,
    },
    {
      title: 'Cartera',
      rows: [
        ['Pagos pendientes', totals.clientPending],
        ['Comisiones pendientes', totals.commissionPending],
        ['Comisiones pendientes sin fecha', totals.withoutForecast],
        ['Comisiones cobradas sin fecha', totals.undatedCollected],
      ] as const,
    },
  ];
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {sections.map((section) => (
        <section key={section.title}>
          <h2 className="border-b border-neutral-200 pb-2 font-semibold first-letter:uppercase">
            {section.title}
          </h2>
          <dl className="divide-y divide-neutral-100">
            {section.rows.map(([label, amount]) => (
              <div key={label} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                <dt>{label}</dt>
                <dd className="font-medium tabular-nums">{moneyText(amount / 100)}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

function FinanceTable({
  title,
  headers,
  rows,
}: {
  title: string;
  headers: string[];
  rows: { policy: FinancePolicy; href: string | null; cells: string[] }[];
}): JSX.Element {
  return (
    <section className="space-y-2">
      <h2 className="font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-neutral-600">Sin resultados</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-neutral-200">
          <table aria-label={title} className="w-full text-left text-sm">
            <thead className="border-b border-neutral-200 bg-neutral-50">
              <tr>
                {headers.map((label) => (
                  <th key={label} scope="col" className="whitespace-nowrap px-3 py-2 font-medium">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {rows.map(({ policy, href, cells }) => {
                const label = `${policy.insurer} ${policy.policy_number ?? '· Sin número'}`;
                return (
                  <tr key={policy.id}>
                    <th scope="row" className="whitespace-nowrap px-3 py-2 font-medium">
                      {href === null ? (
                        label
                      ) : (
                        <Link
                          href={href}
                          className="underline decoration-neutral-300 underline-offset-4 hover:decoration-current"
                        >
                          {label}
                        </Link>
                      )}
                    </th>
                    {cells.map((cell, i) => (
                      <td key={headers[i]} className="whitespace-nowrap px-3 py-2 tabular-nums">
                        {cell}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
