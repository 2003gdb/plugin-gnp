'use client';

// Ties this browser's PostHog events to the signed in person. An admin's "ver como" is identified as the
// admin (never as the agent) and tagged, so the agent's own usage stays separate.
import posthog from 'posthog-js';
import { useEffect } from 'react';

type Props =
  | { actor: 'agent'; userId: string; email: string; name: string }
  | { actor: 'admin_view_as'; userId: string; viewedAgentId: string };

export function AnalyticsIdentity(props: Props): null {
  const { actor, userId } = props;
  const email = props.actor === 'agent' ? props.email : null;
  const name = props.actor === 'agent' ? props.name : null;
  const viewedAgentId = props.actor === 'admin_view_as' ? props.viewedAgentId : null;

  useEffect(() => {
    if (!posthog.__loaded) return;
    if (actor === 'agent') {
      posthog.identify(userId, { email, name, role: 'agent' });
      posthog.unregister('viewed_agent_id');
    } else {
      posthog.identify(userId, { role: 'admin' });
      posthog.register({ viewed_agent_id: viewedAgentId });
    }
    posthog.register({ actor });
  }, [actor, userId, email, name, viewedAgentId]);

  return null;
}
