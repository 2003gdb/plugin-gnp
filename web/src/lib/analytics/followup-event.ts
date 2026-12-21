// One PostHog event per saved follow-up status change in "Por atender", with the seconds since the
// previous change in this tab: how long the agent spent on a person before moving to the next one.
import posthog from 'posthog-js';
import type { FollowupStatus } from '@/lib/crm/attention-queue-types';

let lastChangeAt: number | null = null;

export function trackFollowupChange(change: {
  readonly from: FollowupStatus;
  readonly to: FollowupStatus;
  readonly reason: string;
  readonly origin: string;
}): void {
  if (!posthog.__loaded) return;
  const now = Date.now();
  const secondsSincePrevious =
    lastChangeAt === null ? null : Math.round((now - lastChangeAt) / 1000);
  lastChangeAt = now;
  posthog.capture('followup_status_changed', {
    ...change,
    seconds_since_previous_change: secondsSincePrevious,
  });
}
