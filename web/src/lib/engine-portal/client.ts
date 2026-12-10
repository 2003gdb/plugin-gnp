import {
  actionAcceptedSchema,
  autoIntakeAssessmentSchema,
  captureCatalogSchema,
  confirmedPolicyTermSchema,
  problemSchema,
  problemStatuses,
} from '@insurance-agent-platform/contracts';
import type {
  ActionAccepted,
  AutoIntakeAssessment,
  PortalAction,
  ProblemReason,
  SpecError,
  CaptureCatalog,
  ConfirmedPolicyTerm,
} from '@insurance-agent-platform/contracts';
import { z } from 'zod';
import type { PortalFailure, PortalIssue, PortalResult } from './result';

type CaseReadView =
  | 'conversation_status'
  | 'case_subjects'
  | 'case_file_facts'
  | 'case_file_fact_versions'
  | 'conversation_pending'
  | 'agent_notices'
  | 'conversation_messages'
  | 'portal_actions'
  | 'agent_settings'
  | 'legacy_contact_cases';
const ORDER: Readonly<Record<CaseReadView, string>> = {
  conversation_status: 'conversation_id',
  agent_settings: 'tenant_id',
  legacy_contact_cases: 'conversation_id',
  case_subjects: 'subject_id',
  case_file_facts: 'fact_id',
  case_file_fact_versions: 'fact_id,version',
  conversation_pending: 'position,profile_id',
  agent_notices: 'notice_id',
  conversation_messages: 'created_at,message_id',
  portal_actions: 'created_at,action_id',
};

export interface ReadRequest<T> {
  readonly view: CaseReadView;
  readonly schema: z.ZodType<T>;
  readonly conversationId?: string;
  readonly actionId?: string;
}

export interface PortalClient {
  read<T>(request: ReadRequest<T>): Promise<PortalResult<readonly T[]>>;
  capture(action: PortalAction): Promise<PortalResult<ActionAccepted>>;
  catalog(): Promise<PortalResult<CaptureCatalog>>;
  autoIntake(conversationId: string): Promise<PortalResult<AutoIntakeAssessment>>;
  confirmedPolicyTerm(
    conversationId: string,
    policyId: string,
  ): Promise<PortalResult<ConfirmedPolicyTerm>>;
}

async function confirmedPolicyTerm(
  options: PortalClientOptions,
  conversationId: string,
  policyId: string,
): Promise<PortalResult<ConfirmedPolicyTerm>> {
  if (options.backendUrl === undefined) return { ok: false, error: 'not_configured' };
  try {
    const url = new URL(
      `/portal/v1/conversations/${encodeURIComponent(conversationId)}/confirmed-policy-term`,
      options.backendUrl,
    );
    url.searchParams.set('policy_id', policyId);
    const response = await (options.fetcher ?? fetch)(url, {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: `Bearer ${options.accessToken}`,
        ...(options.bypassSecret === undefined
          ? {}
          : { 'x-vercel-protection-bypass': options.bypassSecret }),
      },
    });
    if (!response.ok) return { ok: false, error: failure(response.status, options.requireMfa) };
    const parsed = confirmedPolicyTermSchema.safeParse(await response.json());
    return parsed.success && parsed.data.policy_id === policyId
      ? { ok: true, value: parsed.data }
      : { ok: false, error: 'invalid_data' };
  } catch {
    return { ok: false, error: 'unavailable' };
  }
}

async function autoIntake(
  options: PortalClientOptions,
  conversationId: string,
): Promise<PortalResult<AutoIntakeAssessment>> {
  if (options.backendUrl === undefined) return { ok: false, error: 'not_configured' };
  try {
    const response = await (options.fetcher ?? fetch)(
      new URL(
        `/portal/v1/conversations/${encodeURIComponent(conversationId)}/auto-intake`,
        options.backendUrl,
      ),
      {
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
        headers: {
          Authorization: `Bearer ${options.accessToken}`,
          ...(options.bypassSecret === undefined
            ? {}
            : { 'x-vercel-protection-bypass': options.bypassSecret }),
        },
      },
    );
    if (!response.ok)
      return {
        ok: false,
        error: response.status === 404 ? 'not_configured' : failure(response.status),
      };
    const parsed = autoIntakeAssessmentSchema.safeParse(await response.json());
    if (
      !parsed.success ||
      parsed.data.tenant_id !== options.tenantId ||
      parsed.data.conversation_id !== conversationId
    )
      return { ok: false, error: 'invalid_data' };
    return { ok: true, value: parsed.data };
  } catch {
    return { ok: false, error: 'unavailable' };
  }
}

async function catalog(options: PortalClientOptions): Promise<PortalResult<CaptureCatalog>> {
  if (options.backendUrl === undefined) return { ok: false, error: 'not_configured' };
  try {
    const response = await (options.fetcher ?? fetch)(
      new URL('/portal/v1/capture-fields?catalog=auto-common-v1', options.backendUrl),
      {
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
        headers: {
          Authorization: `Bearer ${options.accessToken}`,
          ...(options.bypassSecret === undefined
            ? {}
            : { 'x-vercel-protection-bypass': options.bypassSecret }),
        },
      },
    );
    if (!response.ok)
      return {
        ok: false,
        error:
          response.status === 404 ? 'not_configured' : failure(response.status, options.requireMfa),
      };
    const json: unknown = await response.json();
    const parsed = captureCatalogSchema.safeParse(json);
    return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: 'invalid_data' };
  } catch {
    return { ok: false, error: 'unavailable' };
  }
}

export interface PortalClientOptions {
  readonly supabaseUrl: string;
  readonly publishableKey: string;
  readonly accessToken: string;
  readonly tenantId: string;
  readonly backendUrl: string | undefined;
  readonly bypassSecret: string | undefined;
  readonly requireMfa?: boolean;
  readonly fetcher?: typeof fetch;
}

function failure(status: number, requireMfa = true): PortalIssue {
  if (status === 401) return 'session';
  if (status === 403) return requireMfa ? 'mfa' : 'forbidden';
  if (status === 404) return 'not_found';
  return 'unavailable';
}

async function readPage<T>(
  options: PortalClientOptions,
  input: ReadRequest<T>,
  offset: number,
): Promise<PortalResult<readonly T[]>> {
  const url = new URL(`/rest/v1/${input.view}`, options.supabaseUrl);
  url.searchParams.set('select', '*');
  url.searchParams.set('order', ORDER[input.view]);
  url.searchParams.set('tenant_id', `eq.${options.tenantId}`);
  if (input.conversationId !== undefined)
    url.searchParams.set('conversation_id', `eq.${input.conversationId}`);
  if (input.actionId !== undefined) url.searchParams.set('action_id', `eq.${input.actionId}`);
  url.searchParams.set('limit', '200');
  url.searchParams.set('offset', String(offset));
  const response = await (options.fetcher ?? fetch)(url, {
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
    headers: {
      apikey: options.publishableKey,
      Authorization: `Bearer ${options.accessToken}`,
      'Accept-Profile': 'portal_api',
    },
  });
  if (!response.ok) return { ok: false, error: failure(response.status, options.requireMfa) };
  const json: unknown = await response.json();
  const parsed = z.array(input.schema).safeParse(json);
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: 'invalid_data' };
}

async function read<T>(
  options: PortalClientOptions,
  input: ReadRequest<T>,
): Promise<PortalResult<readonly T[]>> {
  const rows: T[] = [];
  try {
    for (let offset = 0; offset <= 5000;) {
      const page = await readPage(options, input, offset);
      if (!page.ok) return page;
      if (page.value.length === 0) return { ok: true, value: rows };
      rows.push(...page.value);
      offset += page.value.length;
    }
    // Never turn a truncated history into a complete, editable case file.
    return { ok: false, error: 'unavailable' };
  } catch {
    return { ok: false, error: 'unavailable' };
  }
}

const SPEC_ISSUES: Readonly<Partial<Record<SpecError, PortalIssue>>> = {
  sensitive_data: 'sensitive_data',
  unknown_subject: 'unknown_subject',
  incompatible_subject: 'incompatible_subject',
  field_not_capturable: 'not_capturable',
  field_needs_subject: 'incompatible_subject',
  unknown_field: 'invalid_data',
};
const PROBLEM_ISSUES: Readonly<Partial<Record<ProblemReason, PortalIssue>>> = {
  legacy_contact_not_found: 'legacy_contact_not_found',
  legacy_contact_conflict: 'legacy_contact_conflict',
  legacy_contact_link_unavailable: 'legacy_contact_link_unavailable',
  version_conflict: 'version_conflict',
  forbidden_role: 'forbidden',
  unknown_subject: 'unknown_subject',
  incompatible_subject: 'incompatible_subject',
  service_window_closed: 'service_window_closed',
  action_id_reused: 'action_id_reused',
  validation_failed: 'action_invalid',
  spec_validation_failed: 'action_invalid',
  payload_too_large: 'action_invalid',
  unsupported_media_type: 'action_invalid',
  unauthenticated: 'session',
  mfa_required: 'mfa',
  conversation_not_found: 'not_found',
};

function rejectedProblem(json: unknown, status: number, requireMfa = true): PortalFailure {
  const problem = problemSchema.safeParse(json);
  if (
    !problem.success ||
    problem.data.status !== status ||
    problemStatuses[problem.data.reason] !== status
  )
    return { ok: false, error: failure(status, requireMfa) };
  const { reason } = problem.data;
  const kind = problem.data.spec_error?.kind;
  const issue = kind === undefined ? undefined : SPEC_ISSUES[kind];
  return {
    ok: false,
    error: issue ?? PROBLEM_ISSUES[reason] ?? failure(status, requireMfa),
    reason,
    // A server failure could follow a committed transaction; never unlock a new intent for it.
    ...(status < 500 ? { definitive: true as const } : {}),
  };
}

async function capture(
  options: PortalClientOptions,
  action: PortalAction,
): Promise<PortalResult<ActionAccepted>> {
  if (options.backendUrl === undefined)
    return { ok: false, error: 'not_configured', definitive: true };
  try {
    const response = await (options.fetcher ?? fetch)(
      new URL('/portal/v1/actions', options.backendUrl),
      {
        method: 'POST',
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${options.accessToken}`,
          ...(options.bypassSecret === undefined
            ? {}
            : {
                'x-vercel-protection-bypass': options.bypassSecret,
              }),
        },
        body: JSON.stringify(action),
      },
    );
    const json: unknown = await response.json();
    if (!response.ok) return rejectedProblem(json, response.status, options.requireMfa);
    const result = actionAcceptedSchema.safeParse(json);
    return response.status === 202 && result.success && result.data.action_id === action.action_id
      ? { ok: true, value: result.data }
      : { ok: false, error: 'invalid_data' };
  } catch {
    return { ok: false, error: 'unavailable' };
  }
}

/** Only user JWT + publishable key. No service-role client or direct engine table access. */
export function portalClient(options: PortalClientOptions): PortalClient {
  return {
    read: (input) => read(options, input),
    capture: (action) => capture(options, action),
    catalog: () => catalog(options),
    autoIntake: (conversationId) => autoIntake(options, conversationId),
    confirmedPolicyTerm: (conversationId, policyId) =>
      confirmedPolicyTerm(options, conversationId, policyId),
  };
}
