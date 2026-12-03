// The "Resumen" view of a person: their group, what GNP still needs to quote, and one line per policy
// (insurer, car, plates, end of term, status). Premiums only show in the policy detail.
import type { JSX } from 'react';
import { missingToQuote, orText, policyStatus, type Portfolio } from '@/lib/crm/portfolio-types';

const STATUS_STYLE: Record<string, string> = {
  vigente: 'text-emerald-700',
  vencida: 'text-neutral-500',
  cancelada: 'text-red-700',
  'sin fecha': 'text-neutral-500',
};

const dateMx = (iso: string | null): string =>
  iso === null
    ? '—'
    : new Date(`${iso}T00:00:00Z`).toLocaleDateString('es-MX', {
        timeZone: 'UTC',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

export function PortfolioSummary({ portfolio }: { portfolio: Portfolio }): JSX.Element {
  const today = new Date().toISOString().slice(0, 10);
  const missing = missingToQuote(portfolio);
  const cars = new Map(portfolio.vehicles.map((v) => [v.id, v]));
  const { group } = portfolio;
  return (
    <section className="space-y-3">
      {group.main === null && group.members.length === 0 ? null : (
        <p className="text-sm text-neutral-600">
          {group.main === null
            ? `Persona principal de un grupo con ${group.members.map((m) => m.name).join(', ')}`
            : `Grupo de ${group.main.name}`}
        </p>
      )}
      {missing.length === 0 ? null : (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          ⚠ Para cotizar falta: {missing.join(', ')}
        </p>
      )}
      <div>
        <h3 className="mb-1 text-[13px] font-medium text-neutral-500">
          Pólizas ({String(portfolio.policies.length)})
        </h3>
        {portfolio.policies.length === 0 ? (
          <p className="text-sm text-neutral-500">Sin pólizas registradas.</p>
        ) : (
          <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200">
            {portfolio.policies.map((p) => {
              const car = p.vehicle_id === null ? undefined : cars.get(p.vehicle_id);
              const status = policyStatus(p, today);
              const maybeCancelled =
                !p.cancelled && (p.cancel_ot !== null || p.cancel_date !== null);
              return (
                <li key={p.id} className="flex flex-wrap items-baseline gap-x-2 px-3 py-2 text-sm">
                  <span className="font-medium">{p.insurer}</span>
                  <span className="text-neutral-600">
                    {orText(
                      [car?.brand, car?.description, car?.model_year]
                        .filter((x) => x !== null && x !== undefined)
                        .join(' '),
                      'Carro sin datos',
                    )}
                  </span>
                  <span className="text-neutral-500">{car?.plates ?? ''}</span>
                  <span className="text-neutral-500">vence {dateMx(p.end_on)}</span>
                  <span className={STATUS_STYLE[status]}>{status}</span>
                  {maybeCancelled ? (
                    <span className="text-amber-700">posible cancelación</span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
