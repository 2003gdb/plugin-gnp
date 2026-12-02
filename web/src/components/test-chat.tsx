// Preserve the portal's test-card design without a second conversation engine.
import Link from 'next/link';
import type { JSX } from 'react';

interface TestChatProps {
  readonly onUpdate?: () => void;
  readonly onboarding?: boolean;
  /** Where "Ver expedientes" goes: /clientes, or the clients list of an admin's "ver como". */
  readonly clientsHref?: string;
}

/** The previous callback remains type-compatible; this retired chat performs no writes or fetches. */
export function TestChat({
  onboarding = false,
  clientsHref = '/clientes',
}: TestChatProps): JSX.Element {
  return (
    <section className="overflow-hidden rounded-2xl border border-neutral-200">
      <div className="bg-emerald-700 px-4 py-3 text-sm font-medium text-white">Tu asistente</div>
      <div className="space-y-4 bg-[#efeae2] px-4 py-6">
        <div className="space-y-3 rounded-lg bg-white p-4 text-sm shadow-sm">
          <h2 className="font-semibold">Revisa las conversaciones en sus expedientes</h2>
          <p>
            La prueba de chat anterior está retirada. En cada expediente puedes consultar las
            respuestas, los datos recopilados y lo que falta por completar.
          </p>
          <p>Esta pantalla no envía mensajes ni crea conversaciones de prueba.</p>
        </div>
        {onboarding ? (
          <p className="text-sm">Continúa al portal para consultar los expedientes.</p>
        ) : (
          <Link
            href={clientsHref}
            className="inline-block rounded-xl bg-emerald-700 px-4 py-2 text-sm font-medium text-white"
          >
            Ver expedientes
          </Link>
        )}
      </div>
    </section>
  );
}
