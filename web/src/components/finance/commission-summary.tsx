// One line of commission by status: "Cobrado $X · Por cobrar $Y · Descuento −$D · si renuevan +$Z".
// Parts at zero are left out; Cobrado shows unless the month only has "sin reporte" money. Descuento is
// commission the insurer takes back for cancelled policies (owner, 2026-12-15).
import type { JSX } from 'react';
import type { MonthTotals } from '@/lib/finance/months';
import { formatPesos } from './money';

type Totals = Pick<MonthTotals, 'collected' | 'pending' | 'unreported' | 'projected' | 'clawback'>;

/** What the month's bar measures: money coming in, before discounts. */
export const total = (t: Totals): number => t.collected + t.pending + t.unreported + t.projected;

function parts(t: Totals): [string, number][] {
  const out: [string, number][] = [];
  if (t.collected > 0 || t.unreported === 0) out.push(['Cobrado', t.collected]);
  if (t.pending > 0) out.push(['Por cobrar', t.pending]);
  if (t.unreported > 0) out.push(['Sin reporte', t.unreported]);
  if (t.clawback > 0) out.push(['Descuento', -t.clawback]);
  return out;
}

export function summaryText(t: Totals): string {
  const text = parts(t).map(([label, value]) => `${label} ${formatPesos(value)}`);
  if (t.projected > 0) text.push(`si renuevan +${formatPesos(t.projected)}`);
  return text.join(' · ');
}

export function CommissionSummary(props: {
  totals: Totals;
  netPremium?: number | undefined;
}): JSX.Element {
  const { totals } = props;
  const lead: [string, number][] =
    props.netPremium === undefined ? [] : [['Prima neta', props.netPremium]];
  return (
    <p className="text-[13px] text-neutral-500 tabular-nums">
      {[...lead, ...parts(totals)].map(([label, value], i) => (
        <span key={label}>
          {i > 0 ? ' · ' : null}
          {label} <span className="font-semibold text-neutral-900">{formatPesos(value)}</span>
        </span>
      ))}
      {totals.projected > 0 ? <> · si renuevan +{formatPesos(totals.projected)}</> : null}
    </p>
  );
}
