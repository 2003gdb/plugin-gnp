import Link from 'next/link';
import type { JSX } from 'react';
import { mayRoleSend } from '@insurance-agent-platform/contracts';
import {
  checkCaseCorrection,
  refreshCaseFile,
  submitCaseCorrection,
} from '@/app/actions/case-file';
import { checkEngineControl, sendCaseControl } from '@/app/actions/case-controls';
import { CaseWorkspace } from '@/components/crm/case-workspace';
import { LegacyCaseLinkSection } from '@/components/crm/legacy-case-link-section';
import { loadCaseFile } from '@/lib/engine-portal/case-file';
import { ISSUE_TEXT } from '@/lib/engine-portal/result';
import { enginePortalSession } from '@/lib/engine-portal/server';

export default async function CasePage({
  params,
}: {
  params: Promise<{ conversationId: string }>;
}): Promise<JSX.Element> {
  const { conversationId } = await params;
  const session = await enginePortalSession();
  const allowed = (kind: 'capture_field' | 'pause_assistant'): boolean =>
    session.ok && session.value.actionsConfigured && mayRoleSend(session.value.role, kind);
  const file = session.ok
    ? await loadCaseFile(session.value.client, {
        tenantId: session.value.tenantId,
        conversationId,
      })
    : session;
  return (
    <div className="mx-auto max-w-4xl space-y-5 px-5 py-6">
      <Link href="/clientes" className="inline-block py-2 text-sm underline">
        Volver a clientes y casos
      </Link>
      <h1 className="text-2xl font-semibold">Expediente del motor</h1>
      {!file.ok ? (
        <div role="alert" className="space-y-2 rounded-xl bg-amber-50 p-4">
          <p>{ISSUE_TEXT[file.error]}</p>
          {file.error === 'mfa' ? (
            <Link href="/verificar" className="underline">
              Verificar segundo factor
            </Link>
          ) : null}
          <p className="text-sm">
            Actualiza la página para volver a consultar. No se crea un caso ni se toman datos del
            contacto antiguo.
          </p>
        </div>
      ) : (
        <>
          <CaseWorkspace
            key={file.value.status.conversation_id}
            initial={file.value}
            canControl={allowed('pause_assistant')}
            controls={{ submit: sendCaseControl, inspect: checkEngineControl }}
            canEdit={allowed('capture_field')}
            operations={{
              submit: submitCaseCorrection,
              inspect: checkCaseCorrection,
              refresh: refreshCaseFile,
            }}
          />
          {session.ok && mayRoleSend(session.value.role, 'link_legacy_contact') ? (
            <LegacyCaseLinkSection
              conversationId={conversationId}
              configured={session.value.actionsConfigured}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
