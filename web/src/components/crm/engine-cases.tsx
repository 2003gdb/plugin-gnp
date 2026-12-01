import type { JSX } from 'react';
import { listCases } from '@/lib/engine-portal/case-file';
import { enginePortalSession } from '@/lib/engine-portal/server';
import { CaseList } from './case-list';

export async function EngineCases(): Promise<JSX.Element> {
  const session = await enginePortalSession();
  const result = session.ok
    ? await listCases(session.value.client, session.value.tenantId)
    : session;
  return <CaseList result={result} />;
}
