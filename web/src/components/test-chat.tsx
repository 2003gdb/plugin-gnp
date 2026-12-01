// Preserve the portal's test-card design without a second conversation engine.
import Link from 'next/link';
import type { JSX } from 'react';
import { whatsappTrialHref } from '@/lib/whatsapp/trial-link';
import type { TrialConnection } from '@/lib/whatsapp/trial-link';

interface TestChatProps {
  readonly onUpdate?: () => void;
  readonly onboarding?: boolean;
  readonly connection?: TrialConnection | null;
}

/** The previous callback remains type-compatible; this retired chat performs no writes or fetches. */
export function TestChat({ onboarding = false, connection }: TestChatProps): JSX.Element {
  const whatsappHref = whatsappTrialHref(connection);
  return (
    <section className="overflow-hidden rounded-2xl border border-neutral-200">
      <div className="bg-emerald-700 px-4 py-3 text-sm font-medium text-white">Tu asistente</div>
      <div className="space-y-4 bg-[#efeae2] px-4 py-6">
        <div className="space-y-3 rounded-lg bg-white p-4 text-sm shadow-sm">
          <h2 className="font-semibold">Prueba tu asistente por WhatsApp</h2>
          <p>
            Escribe al número conectado y después revisa aquí las respuestas y los datos del
            expediente.
          </p>
          <p>
            Si ya aceptaste el aviso de consentimiento, continúa con tu conversación. Si aparece por
            primera vez, responde al aviso antes de aportar datos.
          </p>
          {whatsappHref === undefined ? (
            <p>La conexión de WhatsApp no está lista para abrir esta prueba. Revisa su estado.</p>
          ) : (
            <>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block rounded-xl bg-emerald-700 px-4 py-2 text-sm font-medium text-white"
              >
                Abrir WhatsApp
              </a>
              <p>El botón abre la conversación; tú eliges cuándo enviar el mensaje.</p>
            </>
          )}
        </div>
        {onboarding ? (
          <p className="text-sm">Continúa al portal para consultar los expedientes.</p>
        ) : (
          <Link
            href="/clientes"
            className="inline-block rounded-xl bg-emerald-700 px-4 py-2 text-sm font-medium text-white"
          >
            Ver expedientes
          </Link>
        )}
      </div>
    </section>
  );
}
