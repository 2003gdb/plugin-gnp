import type { JSX } from 'react';
import {
  checkLegacyLink,
  refreshLegacyAssociation,
  sendLegacyLink,
} from '@/app/actions/legacy-links';
import type { PortalSession } from '@/lib/engine-portal/server';
import { LegacyCaseLink } from './legacy-case-link';
import { LinkedPolicyTerm } from './linked-policy-term';

export async function LegacyCaseLinkSection(props: {
  readonly conversationId: string;
  readonly session: PortalSession;
  readonly policyId: string | string[] | undefined;
}): Promise<JSX.Element> {
  const { conversationId, session, policyId } = props;
  const initial = await refreshLegacyAssociation(conversationId);
  return (
    <>
      <LegacyCaseLink
        key={conversationId}
        conversationId={conversationId}
        configured={session.actionsConfigured}
        initial={initial}
        operations={{
          submit: sendLegacyLink,
          inspect: checkLegacyLink,
          refresh: refreshLegacyAssociation,
        }}
      />
      {session.role === 'agent_owner' &&
      session.actionsConfigured &&
      initial.ok &&
      initial.value.contact !== null ? (
        <LinkedPolicyTerm
          conversationId={conversationId}
          session={session}
          contactId={initial.value.contact.id}
          requestedPolicyId={policyId}
        />
      ) : null}
    </>
  );
}
