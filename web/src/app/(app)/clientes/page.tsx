import { requireAgent } from '@/lib/auth';
import { readAgendaSession } from '@/lib/crm/agenda-session';
import { ISSUE_TEXT } from '@/lib/engine-portal/result';
import type { PortalIssue } from '@/lib/engine-portal/result';
import Link from 'next/link';
import type { JSX } from 'react';
import { ClientsPageView } from '@/components/crm/clients-page';
import { listClients, listInsurers, loadClientDetail } from '@/lib/crm/clients-data';
import { loadAttention } from '@/lib/crm/attention';
import { panelTab, parseListQuery } from '@/lib/crm/list-query';
import { createClient } from '@/lib/supabase/server';

const NO_PAGE = { rows: [], more: false };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

  const supabase = await createClient();
  const [page, open, insurers, attention] = await Promise.all([
    query.attention === null ? listClients(query, 0, supabase) : Promise.resolve(NO_PAGE),
    openId !== null ? loadClientDetail(openId, supabase) : Promise.resolve(null),
    listInsurers(supabase),
    loadAttention({
      db: supabase,
      agentId: agent.id,
      session: { ok: true, value: access.value.session },
      filter: query.attention,
      canCreateProspects: true,
    }),
  ]);
  return (
    <ClientsPageView
      scope={agent.id}
      query={query}
      page={page}
      attention={attention}
      open={open}
      tab={panelTab(query, params['tab'])}
      insurers={insurers}
    />
  );
}

function AgendaUnavailable({ issue }: { issue: PortalIssue }): JSX.Element {
  return (
    <div className="space-y-6 px-5 py-6">
      <section role="alert" className="space-y-3 rounded-xl border border-amber-200 p-4">
        <h2 className="font-semibold">Agenda comercial protegida</h2>
        <p>{ISSUE_TEXT[issue]}</p>
        {issue === 'mfa' ? (
          <Link className="underline" href="/verificar">
            Verificar segundo factor
          </Link>
        ) : null}
        <p className="text-sm text-neutral-500">
          Solo el propietario puede acceder a esta agenda. Los permisos de los expedientes se
          comprueban por separado.
        </p>
      </section>
    </div>
  );
}
