import type { JSX } from 'react';
import { CasePageView } from '@/components/crm/case-page';

export default async function CasePage({
  params,
}: {
  params: Promise<{ conversationId: string }>;
}): Promise<JSX.Element> {
  const { conversationId } = await params;
  return <CasePageView conversationId={conversationId} />;
}
