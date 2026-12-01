import Link from 'next/link';
import type { JSX } from 'react';
import { Card } from '@/components/ui';
import { readLegacyLinks } from '@/lib/engine-portal/legacy-links';
import { ISSUE_TEXT } from '@/lib/engine-portal/result';
import { enginePortalSession } from '@/lib/engine-portal/server';

/** Caller already read this exact contact through public RLS. Never choose a case by its phone. */
export async function LegacyLinkedCases({
  contactId,
}: {
  readonly contactId: string;
}): Promise<JSX.Element> {
  const session = await enginePortalSession();
  const result = session.ok
    ? await readLegacyLinks(session.value.client, session.value.tenantId)
    : session;
  const links = result.ok ? result.value.filter((row) => row.legacy_contact_id === contactId) : [];
  return (
    <Card className="space-y-3">
      <h2 className="font-semibold">Expedientes vinculados</h2>
      {!result.ok ? (
        <div role="alert" className="space-y-2 text-sm">
          <p>{ISSUE_TEXT[result.error]}</p>
          {result.error === 'mfa' ? (
            <Link href="/verificar" className="underline">
              Verificar segundo factor
            </Link>
          ) : null}
        </div>
      ) : links.length === 0 ? (
        <p className="text-sm text-neutral-600">
          Este contacto aún no tiene un expediente vinculado. Abre el expediente correspondiente y
          elige el contacto para asociarlos.
        </p>
      ) : (
        <ul className="space-y-2">
          {links.map((row) => (
            <li key={row.conversation_id}>
              <Link href={`/clientes/casos/${row.conversation_id}`} className="underline">
                Abrir expediente · {row.conversation_id}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-neutral-600">
        Las respuestas, correcciones y el control del asistente están en cada expediente.
      </p>
      <Link href="/clientes" className="text-sm underline">
        Consultar expedientes
      </Link>
    </Card>
  );
}
