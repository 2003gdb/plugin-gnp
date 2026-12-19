import type { JSX } from 'react';
import type { EstimatedVerification } from '@/lib/crm/vehicle-verification';

export function VerificationPeriods({
  periods,
  openClient,
  prefetchClient,
}: {
  periods: readonly EstimatedVerification[];
  openClient: (id: string, name: string) => void;
  prefetchClient: (id: string) => void;
}): JSX.Element {
  return (
    <section aria-labelledby="verification-periods" className="border-t border-neutral-200/80">
      <h2 id="verification-periods" className="px-4 pt-3 text-sm font-semibold text-neutral-900">
        Periodos estimados
      </h2>
      <p className="px-4 pb-3 pt-1 text-xs text-neutral-600">
        {periods.length === 0
          ? 'Sin periodos estimados para este mes.'
          : 'Por placa y estado registrado. Confirma con el cliente si ya verificó o tiene otra vigencia.'}
      </p>
      <ul className="divide-y divide-neutral-100">
        {periods.map(({ id, contactId, title, vehicle, period }) => {
          const content = (
            <>
              <span className="block break-words font-medium text-neutral-900">{title}</span>
              {vehicle !== '' ? (
                <span className="block break-words text-xs text-neutral-600">{vehicle}</span>
              ) : null}
              <span className="block text-xs font-medium text-teal-800">{period}</span>
            </>
          );
          return (
            <li key={id}>
              {contactId === null ? (
                <div className="space-y-0.5 px-4 py-2.5 text-sm">{content}</div>
              ) : (
                <button
                  type="button"
                  aria-haspopup="dialog"
                  className="w-full space-y-0.5 px-4 py-2.5 text-left text-sm hover:bg-neutral-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600"
                  onPointerEnter={() => { prefetchClient(contactId); }}
                  onFocus={() => { prefetchClient(contactId); }}
                  onClick={() => { openClient(contactId, title); }}
                >
                  {content}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
