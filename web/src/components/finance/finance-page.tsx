// Finanzas (owner, 2026-12-13): what the agent earns each month and what following up clients is
// worth. Read only. `viewAs` is the agent an admin is viewing in "ver como".
import type { JSX } from 'react';
import { loadFinance } from '@/lib/finance/finance-data';
import { ATTENTION_QUERY, listHref, listPaths } from '@/lib/crm/list-query';
import type { ClientPanelProps } from '@/components/crm/use-client-panel';
import { FinanceMonthsView } from './finance-months';
import { SavingsStrip } from './savings-strip';

export async function FinancePage({
  agentId,
  viewAs,
  month,
  clientPanel,
}: {
  agentId: string;
  viewAs?: string | undefined;
  month: string | string[] | undefined;
  /** For the client card that opens over the page. */
  clientPanel: Omit<ClientPanelProps, 'viewAs'>;
}): Promise<JSX.Element> {
  const view = await loadFinance(agentId, month);
  const paths = listPaths(viewAs);
  return (
    <div className="min-h-full">
      <header className="border-b border-neutral-200/80 px-5 pt-5 pb-4">
        <h1 className="text-lg font-semibold">Finanzas</h1>
      </header>
      <div className="mx-auto max-w-5xl space-y-10 px-5 py-6">
        <SavingsStrip
          savings={view.savings}
          attentionHref={listHref(ATTENTION_QUERY, { path: paths.path })}
        />
        <FinanceMonthsView
          key={view.month}
          data={{ policies: view.policies, months: view.months }}
          currentMonth={view.currentMonth}
          initialMonth={view.month}
          base={paths.base}
          clientsPath={paths.path}
          uncounted={view.uncounted}
          clientPanel={{ ...clientPanel, viewAs }}
        />
      </div>
    </div>
  );
}
