// What following up clients is worth, in the agent's favor (owner, 2026-12-13: "Always phrame it to
// be make it rewarding for the user"; never credit the platform).
import Link from 'next/link';
import type { JSX, ReactNode } from 'react';
import type { FollowupSavings } from '@/lib/finance/followup-savings';
import { formatPesos, plural } from './money';

function Figure(props: {
  label: string;
  amount: number;
  tone: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <div className="space-y-0.5 px-5 py-4">
      <p className="text-[13px] text-neutral-500">{props.label}</p>
      <p className={`text-[22px] leading-tight font-semibold tabular-nums ${props.tone}`}>
        {formatPesos(props.amount)}
      </p>
      <p className="text-[13px] text-neutral-500">{props.children}</p>
    </div>
  );
}

export function SavingsStrip({
  savings,
  attentionHref,
}: {
  savings: FollowupSavings;
  attentionHref: string;
}): JSX.Element {
  const { saved, atRisk, lost } = savings;
  return (
    <section
      aria-label="Seguimiento de clientes"
      className="grid divide-y divide-neutral-200/80 rounded-xl border border-neutral-200/80 sm:grid-cols-3 sm:divide-x sm:divide-y-0"
    >
      <Figure label="Ahorraste" amount={saved.amount} tone="text-emerald-700">
        {saved.count === 0
          ? 'Aún sin clientes recuperados'
          : `contactando a ${plural(saved.count, 'cliente', 'clientes')}`}
      </Figure>
      <Figure label="Por recuperar" amount={atRisk.amount} tone="text-neutral-900">
        {atRisk.count === 0 ? (
          'Nadie por atender'
        ) : (
          <Link
            href={attentionHref}
            className="underline decoration-neutral-300 underline-offset-2 transition-colors hover:text-neutral-800 hover:decoration-neutral-500"
          >
            {plural(atRisk.count, 'cliente por atender', 'clientes por atender')}
          </Link>
        )}
      </Figure>
      <Figure label="No se recuperó" amount={lost.amount} tone="text-neutral-500">
        {lost.count === 0
          ? 'Ninguna póliza cancelada'
          : plural(lost.count, 'póliza cancelada', 'pólizas canceladas')}
      </Figure>
    </section>
  );
}
