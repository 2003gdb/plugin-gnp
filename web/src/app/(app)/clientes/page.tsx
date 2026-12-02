import { requireAgent } from '@/lib/auth';
import { readAgendaSession } from '@/lib/crm/agenda-session';
import { ISSUE_TEXT } from '@/lib/engine-portal/result';
import type { PortalIssue } from '@/lib/engine-portal/result';
import Link from 'next/link';
import { EngineCases } from '@/components/crm/engine-cases';
import type { JSX } from 'react';
import type { Tab } from '@/components/crm/client-drawer';
import { ClientsView } from '@/components/crm/clients-view';
import { FilterBar, TypeTabs } from '@/components/crm/clients-toolbar';
import { listClients, listInsurers, loadClientDetail } from '@/lib/crm/clients-data';
import { isFiltered, listKey, parseListQuery } from '@/lib/crm/list-query';
import { createClient } from '@/lib/supabase/server';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseTab(value: string | string[] | undefined): Tab {
  if (value === 'mas' || value === 'conversacion' || value === 'expedientes') return value;
  return 'datos';
}

// First page of clients and, for a shared link (?cliente=), that client's panel. After this render
// the list, the panel and edits all run in the browser (components/crm/clients-view.tsx).
export default async function ClientesPage({
  searchParams,
}: PageProps<'/clientes'>): Promise<JSX.Element> {
  const agent = await requireAgent();
  const access = await readAgendaSession();
  if (!access.ok) return <AgendaUnavailable issue={access.error} />;
  const params = await searchParams;
  const query = parseListQuery(params);
  const cliente = params['cliente'];
  const openId = typeof cliente === 'string' && UUID.test(cliente) ? cliente : null;
  const tab = parseTab(params['tab']);

  const supabase = await createClient();
  const [page, open, insurers] = await Promise.all([
    listClients(query, 0, supabase),
    openId !== null ? loadClientDetail(openId, supabase) : Promise.resolve(null),
    listInsurers(supabase),
  ]);
  const filtered = isFiltered(query);

  return (
    <div className="flex min-h-full flex-col">
      <header className="border-b border-neutral-200/80 px-5 py-5 space-y-6">
        <EngineCases />
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">Contactos y relación comercial</h2>
          <p className="text-sm text-neutral-500">
            Los datos históricos se conservan separados. Abre un expediente para consultar sujetos,
            corregir datos y responder.
          </p>
        </div>
        <TypeTabs query={query} />
      </header>
      <FilterBar query={query} insurers={insurers} />
      <ClientsView
        // A new search or filter starts a fresh list.
        key={`${agent.id}|${listKey(query)}`}
        scope={agent.id}
        initialRows={page.rows}
        initialMore={page.more}
        initialOpen={open}
        initialTab={tab}
        emptyText={
          filtered
            ? 'Ningún cliente coincide.'
            : 'No hay contactos históricos. Los expedientes del motor se consultan arriba.'
        }
      />
    </div>
  );
}

function AgendaUnavailable({ issue }: { issue: PortalIssue }): JSX.Element {
  return (
    <div className="space-y-6 px-5 py-6">
      <EngineCases />
      <section role="alert" className="space-y-3 rounded-xl border border-amber-200 p-4">
        <h2 className="font-semibold">Agenda comercial protegida</h2>
        <p>{ISSUE_TEXT[issue]}</p>
        {issue === 'mfa' ? (
          <Link className="underline" href="/verificar">
            Verificar segundo factor
          </Link>
        ) : null}
        <p className="text-sm text-neutral-500">
          La agenda anterior requiere propietario y segundo factor. Los permisos de los expedientes
          se comprueban por separado.
        </p>
      </section>
    </div>
  );
}
