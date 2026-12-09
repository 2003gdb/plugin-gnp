import Link from 'next/link';
import type { JSX } from 'react';
import { mayRoleSend } from '@insurance-agent-platform/contracts';
import {
  checkCaseCorrection,
  refreshCaseFile,
  refreshViewedCaseFile,
  submitCaseCorrection,
} from '@/app/actions/case-file';
import { checkEngineControl, sendCaseControl } from '@/app/actions/case-controls';
import { portalSessionFor } from '@/lib/admin/view-as-portal';
import { listPaths } from '@/lib/crm/list-query';
import { loadCaseFile } from '@/lib/engine-portal/case-file';
import { ISSUE_TEXT, type PortalIssue } from '@/lib/engine-portal/result';
import { CaseWorkspace } from './case-workspace';
import { LegacyCaseLinkSection } from './legacy-case-link-section';

// One engine case on its own page. `viewAs`: an admin's "ver como" of that agent, read only (no
// corrections, controls or contact links; lib/admin/view-as-portal.ts).
export async function CasePageView({
  conversationId,
  viewAs,
  policyId,
}: {
  conversationId: string;
  viewAs?: string | undefined;
  policyId?: string | string[] | undefined;
}): Promise<JSX.Element> {
  const session = await portalSessionFor(viewAs);
  const paths = listPaths(viewAs);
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
      <Link href={paths.path} className="inline-block py-2 text-sm underline">
        Volver a clientes y casos
      </Link>
      <h1 className="text-2xl font-semibold">Expediente del motor</h1>
      {!file.ok ? (
        <CaseUnavailable issue={file.error} />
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
              refresh:
                viewAs === undefined ? refreshCaseFile : refreshViewedCaseFile.bind(null, viewAs),
            }}
          />
          {viewAs === undefined &&
          session.ok &&
          mayRoleSend(session.value.role, 'link_legacy_contact') ? (
            <LegacyCaseLinkSection
              conversationId={conversationId}
              session={session.value}
              policyId={policyId}
            />
          ) : null}
        </>
      )}
    </div>
  );
}

function CaseUnavailable({ issue }: { issue: PortalIssue }): JSX.Element {
  return (
    <div role="alert" className="space-y-2 rounded-xl bg-amber-50 p-4">
      <p>{ISSUE_TEXT[issue]}</p>
      {issue === 'mfa' ? (
        <Link href="/verificar" className="underline">
          Verificar segundo factor
        </Link>
      ) : null}
      <p className="text-sm">
        Actualiza la página para volver a consultar. No se crea un caso ni se toman datos del
        contacto antiguo.
      </p>
    </div>
  );
}
