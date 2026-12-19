'use client';

// The 12-month bars and the month table. Every month the page loaded switches instantly and keeps the
// URL (?mes=) in step; a month outside them is loaded from the server.
import { useRouter } from 'next/navigation';
import { useState, type JSX, type MouseEvent } from 'react';
import { listHref, parseListQuery } from '@/lib/crm/list-query';
import { shiftMonth, type FinanceMonths, type MonthData } from '@/lib/finance/months';
import { useClientPanel, type ClientPanelProps } from '@/components/crm/use-client-panel';
import { MonthTable } from './month-table';
import { YearBars } from './year-bars';

const PLAIN_QUERY = parseListQuery({});
/** Cmd/ctrl/shift or a non-left click: let the browser open the link. */
const newTab = (e: MouseEvent<HTMLAnchorElement>): boolean =>
  e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0;

const emptyMonth = (month: string): MonthData => ({
  month,
  netPremium: 0,
  collected: 0,
  pending: 0,
  unreported: 0,
  projected: 0,
  clawback: 0,
  rows: [],
});

export function FinanceMonthsView(props: {
  data: FinanceMonths;
  currentMonth: string;
  initialMonth: string;
  /** '' for the agent, /admin/ver/<agent> in "ver como". */
  base: string;
  /** The clients list, where a client's card opens. */
  clientsPath: string;
  uncounted: number;
  clientPanel: ClientPanelProps;
}): JSX.Element {
  const router = useRouter();
  const client = useClientPanel(props.clientPanel);
  const [month, setMonth] = useState(props.initialMonth);
  const byMonth = new Map(props.data.months.map((m) => [m.month, m]));
  const hrefFor = (m: string): string =>
    m === props.currentMonth ? `${props.base}/finanzas` : `${props.base}/finanzas?mes=${m}`;

  function select(m: string, e: MouseEvent<HTMLAnchorElement>): void {
    if (newTab(e)) return;
    e.preventDefault();
    if (!byMonth.has(m)) {
      router.push(hrefFor(m), { scroll: false });
      return;
    }
    setMonth(m);
    window.history.replaceState(window.history.state, '', hrefFor(m));
  }

  const year = Array.from({ length: 12 }, (_, i) => shiftMonth(props.currentMonth, i))
    .map((m) => byMonth.get(m))
    .filter((m) => m !== undefined);
  const shown = byMonth.get(month) ?? emptyMonth(month);
  return (
    <>
      <YearBars year={year} selected={month} hrefFor={hrefFor} onSelect={select} />
      <MonthTable
        data={shown}
        policies={props.data.policies}
        prev={shiftMonth(month, -1)}
        next={shiftMonth(month, 1)}
        hrefFor={hrefFor}
        onSelect={select}
        client={{
          href: (id) =>
            listHref(PLAIN_QUERY, { cliente: id, tab: 'cotizacion', path: props.clientsPath }),
          onOpen: (id, name, e) => {
            if (newTab(e)) return;
            e.preventDefault();
            client.open(id, name);
          },
        }}
        uncounted={props.uncounted}
      />
      {client.panel}
    </>
  );
}
