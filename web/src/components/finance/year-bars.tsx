// The next 12 months of commission: Cobrado dark, Por cobrar mid, "si renuevan" light on top. Each
// month is a link that opens it in the month table below.
import Link from 'next/link';
import type { JSX, MouseEvent } from 'react';
import type { MonthTotals } from '@/lib/finance/months';
import { CommissionSummary, summaryText, total } from './commission-summary';
import { monthLabel, monthShort } from './money';

const BAR_HEIGHT = 120;

const pct = (value: number, max: number): string => `${String((value / max) * 100)}%`;

type OnSelect = (month: string, e: MouseEvent<HTMLAnchorElement>) => void;

function Bar(props: {
  m: MonthTotals;
  max: number;
  selected: boolean;
  href: string;
  onSelect: OnSelect;
}): JSX.Element {
  const { m, max, selected } = props;
  const pending = m.pending + m.unreported;
  const label = summaryText(m);
  return (
    <Link
      href={props.href}
      scroll={false}
      onClick={(e) => {
        props.onSelect(m.month, e);
      }}
      aria-current={selected ? 'true' : undefined}
      aria-label={`${monthLabel(m.month)}: ${label}`}
      title={label}
      className="group flex flex-col items-center gap-1.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
    >
      <span className="flex w-full flex-col justify-end" style={{ height: BAR_HEIGHT }}>
        <span
          className="w-full rounded-t-[3px] bg-neutral-200 transition-colors group-hover:bg-neutral-300"
          style={{ height: pct(m.projected, max) }}
        />
        <span
          className={`w-full transition-colors ${m.projected > 0 ? '' : 'rounded-t-[3px]'} ${
            selected ? 'bg-neutral-500' : 'bg-neutral-400 group-hover:bg-neutral-500'
          }`}
          style={{ height: pct(pending, max) }}
        />
        <span
          className={`w-full transition-colors ${m.projected + pending > 0 ? '' : 'rounded-t-[3px]'} ${
            selected ? 'bg-neutral-900' : 'bg-neutral-700 group-hover:bg-neutral-800'
          }`}
          style={{ height: pct(m.collected, max) }}
        />
        {total(m) === 0 ? <span className="h-px w-full bg-neutral-200" /> : null}
      </span>
      <span
        className={`text-[11.5px] capitalize tabular-nums ${selected ? 'font-semibold text-neutral-900' : 'text-neutral-500'}`}
      >
        {monthShort(m.month)}
      </span>
    </Link>
  );
}

export function YearBars({
  year,
  selected,
  hrefFor,
  onSelect,
}: {
  year: readonly MonthTotals[];
  selected: string;
  hrefFor: (month: string) => string;
  onSelect: OnSelect;
}): JSX.Element {
  const max = Math.max(1, ...year.map(total));
  const sum = (pick: (m: MonthTotals) => number): number =>
    year.reduce((acc, m) => acc + pick(m), 0);
  return (
    <section aria-labelledby="year-title" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="year-title" className="text-[15px] font-semibold">
          Próximos 12 meses
        </h2>
        <CommissionSummary
          totals={{
            collected: sum((m) => m.collected),
            pending: sum((m) => m.pending),
            unreported: sum((m) => m.unreported),
            projected: sum((m) => m.projected),
            clawback: sum((m) => m.clawback),
          }}
        />
      </div>
      <ol className="grid grid-cols-12 items-end gap-1.5 sm:gap-2.5">
        {year.map((m) => (
          <li key={m.month}>
            <Bar
              m={m}
              max={max}
              selected={m.month === selected}
              href={hrefFor(m.month)}
              onSelect={onSelect}
            />
          </li>
        ))}
      </ol>
    </section>
  );
}
