import Link from 'next/link';
import type { JSX } from 'react';
import type { ConversationStatusRow } from '@insurance-agent-platform/contracts';
import { ISSUE_TEXT } from '@/lib/engine-portal/result';
import type { PortalResult } from '@/lib/engine-portal/result';
import { CASE_STAGE } from './case-labels';

export function CaseList({
  result,
  casePath = '/clientes/casos',
}: {
  readonly result: PortalResult<readonly ConversationStatusRow[]>;
  /** Where each case opens, followed by /<conversation>. */
  readonly casePath?: string;
}): JSX.Element {
  return (
    <section className="space-y-3" aria-label="Casos del motor">
      <h2 className="text-xl font-semibold">Casos del motor</h2>
      {!result.ok ? (
        <div role="status" className="rounded-xl bg-amber-50 p-4">
          <p>{ISSUE_TEXT[result.error]}</p>
          {result.error === 'mfa' ? (
            <Link className="underline" href="/verificar">
              Verificar segundo factor
            </Link>
          ) : null}
        </div>
      ) : result.value.length === 0 ? (
        <p>Aún no hay conversaciones del motor en tu cuenta.</p>
      ) : (
        <ul className="divide-y grid gap-2 sm:grid-cols-2">
          {result.value.map((row) => (
            <li key={row.conversation_id}>
              <Link
                href={`${casePath}/${row.conversation_id}`}
                className="block min-w-0 space-y-1 rounded-xl border border-neutral-200/80 bg-white p-4 hover:bg-neutral-50"
              >
                <p className="break-all font-medium">Caso {row.conversation_id}</p>
                {row.customer_whatsapp === null ? (
                  <p className="text-sm">WhatsApp sin teléfono compartido</p>
                ) : (
                  <p className="text-sm">{row.customer_whatsapp}</p>
                )}
                <p className="text-sm">
                  {CASE_STAGE[row.crm_stage]} · Turno {row.last_turn}
                </p>
                {row.consent_refused ? (
                  <p className="text-sm text-amber-800">Uso rechazado · revisión humana</p>
                ) : row.consent_pending ? (
                  <p className="text-sm">Aviso pendiente</p>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
