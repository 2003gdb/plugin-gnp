'use client';

// The client's portfolio in "ver como": same summary and editor as the agent's panel, acting for the
// viewed agent. Every change goes through the server actions with agentId, which re-check the admin role
// and record the admin as the author.
import { useRouter } from 'next/navigation';
import type { JSX } from 'react';
import { PortfolioDetails } from '@/components/crm/portfolio/portfolio-details';
import { PortfolioSummary } from '@/components/crm/portfolio/portfolio-summary';
import type { Portfolio } from '@/lib/crm/portfolio-types';

export function AdminPortfolio(props: { portfolio: Portfolio; agentId: string }): JSX.Element {
  const router = useRouter();
  return (
    <div className="space-y-6">
      <PortfolioSummary portfolio={props.portfolio} />
      <PortfolioDetails
        portfolio={props.portfolio}
        agentId={props.agentId}
        onDone={() => {
          router.refresh();
        }}
      />
    </div>
  );
}
