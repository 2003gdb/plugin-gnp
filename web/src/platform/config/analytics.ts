// Browser-safe PostHog settings. Optional: without both variables analytics stays off (local, tests).
// Each NEXT_PUBLIC_* is written out literally so Next.js inlines it into the browser bundle.
export interface AnalyticsConfig {
  token: string;
  host: string;
}

export function analyticsConfig(): AnalyticsConfig | null {
  return parseAnalytics(
    process.env['NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN'],
    process.env['NEXT_PUBLIC_POSTHOG_HOST'],
  );
}

/** Exported for tests: the same rule without reading the environment. */
export function parseAnalytics(
  token: string | undefined,
  host: string | undefined,
): AnalyticsConfig | null {
  const t = token?.trim() ?? '';
  const h = host?.trim() ?? '';
  return t === '' || h === '' ? null : { token: t, host: h };
}
