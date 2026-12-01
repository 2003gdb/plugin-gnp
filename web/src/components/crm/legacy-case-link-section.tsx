import type { JSX } from 'react';
import {
  checkLegacyLink,
  refreshLegacyAssociation,
  sendLegacyLink,
} from '@/app/actions/legacy-links';
import { LegacyCaseLink } from './legacy-case-link';

export async function LegacyCaseLinkSection(props: {
  readonly conversationId: string;
  readonly configured: boolean;
}): Promise<JSX.Element> {
  const initial = await refreshLegacyAssociation(props.conversationId);
  return (
    <LegacyCaseLink
      key={props.conversationId}
      {...props}
      initial={initial}
      operations={{
        submit: sendLegacyLink,
        inspect: checkLegacyLink,
        refresh: refreshLegacyAssociation,
      }}
    />
  );
}
