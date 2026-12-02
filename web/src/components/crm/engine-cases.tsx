import type { JSX } from 'react';
import { portalSessionFor } from '@/lib/admin/view-as-portal';
import { listCases } from '@/lib/engine-portal/case-file';
import { listPaths } from '@/lib/crm/list-query';
import { CaseList } from './case-list';

/** `viewAs`: the agent an admin is looking at ("ver como"); their cases, read only. */
export async function EngineCases({
  viewAs,
}: {
  viewAs?: string | undefined;
}): Promise<JSX.Element> {
  const session = await portalSessionFor(viewAs);
  const result = session.ok
    ? await listCases(session.value.client, session.value.tenantId)
    : session;
  return <CaseList result={result} casePath={listPaths(viewAs).cases} />;
}
