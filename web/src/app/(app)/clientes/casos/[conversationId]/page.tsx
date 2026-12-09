import type { JSX } from 'react';
import { CasePageView } from '@/components/crm/case-page';

export default async function CasePage({
  params,
  searchParams,
}: {
  params: Promise<{ conversationId: string }>;
  searchParams: Promise<{ readonly policy_id?: string | string[] }>;
}): Promise<JSX.Element> {
  const [{ conversationId }, query] = await Promise.all([params, searchParams]);
  return <CasePageView conversationId={conversationId} policyId={query.policy_id} />;
}
