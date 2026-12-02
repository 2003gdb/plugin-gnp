import { notFound } from 'next/navigation';
import type { JSX } from 'react';
import { AdminPortfolio } from '@/components/admin/admin-portfolio';
import { ViewAsTable } from '@/components/admin/view-as-table';
import { HistoricalDetails } from '@/components/crm/historical-details';
import { formatPhone } from '@/components/crm/format';
import { currentAdmin } from '@/lib/admin/admins';
import { viewedAgent, viewedClient, viewedClients } from '@/lib/admin/view-as';

// "Ver como" for an allowed admin: the clients as the agent sees them; client data (people, cars,
// policies, groups) can be edited and every change is recorded with the admin as its author. Anyone else gets a plain 404, so the route is not revealed.
export default async function ViewAsPage({
  params,
  searchParams,
}: {
  params: Promise<{ agentId: string }>;
  searchParams: Promise<{ q?: string; c?: string }>;
}): Promise<JSX.Element> {
  const admin = await currentAdmin();
  if (admin === null) notFound();
  const { agentId } = await params;
  const { q = '', c = '' } = await searchParams;
  const agent = await viewedAgent(admin.id, agentId);
  if (agent === null) notFound();
  const [clients, detail] = await Promise.all([
    viewedClients(agentId, q),
    c !== '' ? viewedClient(agentId, c) : Promise.resolve(null),
  ]);
  const base = `/admin/ver/${agentId}`;
  return (
    <main className="mx-auto max-w-6xl space-y-5 px-5 py-6">
      <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900">
        Vista de administrador · <strong>{agent.name}</strong> · los cambios a clientes quedan
        registrados a tu nombre ·{' '}
        <a href="/admin" className="underline">
          cambiar cuenta
        </a>
      </div>
      <form action={base} className="flex gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder="Buscar por nombre, RFC, serie, placas, póliza o teléfono"
          className="w-full rounded-md border border-neutral-300 px-3 py-2"
        />
        <button className="rounded-md bg-neutral-900 px-4 py-2 text-white">Buscar</button>
      </form>
      <p className="text-sm text-neutral-500">
        {clients.length} clientes (máximo 100 por búsqueda)
      </p>
      <div className="overflow-x-auto rounded-lg border border-neutral-200">
        <ViewAsTable clients={clients} base={base} q={q} openId={c !== '' ? c : null} />
      </div>
      {detail !== null && (
        <section className="space-y-3 rounded-lg border border-neutral-200 p-5">
          <h2 className="text-lg font-semibold">
            {detail.name !== '' ? detail.name : 'Sin nombre'}
          </h2>
          <p className="text-sm text-neutral-500">
            {formatPhone(detail.wa_id)} · {detail.client_type} · {detail.lines.join(', ')}
          </p>
          {detail.portfolio === null ? null : (
            <AdminPortfolio portfolio={detail.portfolio} agentId={agentId} />
          )}
          <HistoricalDetails detail={detail} />
        </section>
      )}
    </main>
  );
}
