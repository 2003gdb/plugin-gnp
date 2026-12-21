// Product analytics (PostHog), loaded before the app becomes interactive. Off when the two
// NEXT_PUBLIC_POSTHOG_* variables are missing. Who is signed in is set by AnalyticsIdentity.
import posthog from 'posthog-js';
// Bundled, not lazy-loaded: blockers block these files by name even through our proxy.
import 'posthog-js/dist/posthog-recorder';
import 'posthog-js/dist/dead-clicks-autocapture';
import { sanitizeProperties } from '@/lib/analytics/sanitize';
import { analyticsConfig } from '@/platform/config/analytics';
import { logger } from '@/platform/logger';

const INTERNAL_KEY = 'ph_internal';

/** A team device opens any page once with ?ph_internal=1 (or =0 to undo); the mark stays in this browser. */
function internalDevice(): boolean {
  const flag = new URLSearchParams(window.location.search).get(INTERNAL_KEY);
  if (flag === '1') window.localStorage.setItem(INTERNAL_KEY, '1');
  if (flag === '0') window.localStorage.removeItem(INTERNAL_KEY);
  return window.localStorage.getItem(INTERNAL_KEY) === '1';
}

function startAnalytics(): void {
  const config = analyticsConfig();
  if (config === null) return;
  posthog.init(config.token, {
    api_host: config.host,
    // api_host may be our own proxy path; links to the PostHog app still go to PostHog.
    ui_host: 'https://us.posthog.com',
    defaults: '2026-08-30',
    person_profiles: 'identified_only',
    // Client names, phones and policy data stay out of PostHog: replays show layout and clicks only.
    mask_all_text: true,
    session_recording: { maskAllInputs: true, maskTextSelector: '*' },
    before_send: (event) => {
      sanitizeProperties(event.properties);
      return event;
    },
  });
  // PostHog's remote config moves events to /i/v0/e/, a path blockers drop even on our domain.
  // /e/ is not blocked and PostHog still accepts it, so events stay there.
  Object.defineProperty(posthog, 'analyticsDefaultEndpoint', {
    get: () => '/e/',
    set: () => undefined,
  });
  posthog.register({ internal: internalDevice() });
  // Tells "portal open in a background tab" apart from "looking at it".
  document.addEventListener('visibilitychange', () => {
    posthog.capture(document.visibilityState === 'hidden' ? 'tab_hidden' : 'tab_visible');
  });
}

try {
  startAnalytics();
} catch (error) {
  logger.error('analytics_init_failed', { error });
}
