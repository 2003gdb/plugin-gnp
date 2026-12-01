import type { PortalViewName } from '@insurance-agent-platform/contracts';
import { portalClient } from '../client';
import type { PortalClient, PortalClientOptions } from '../client';

export const TENANT = '0193b2c4-0000-7000-8000-000000008001';
export const CONVERSATION = '0193b2c4-0000-7000-8000-000000008002';
export const SUBJECT = '0193b2c4-0000-7000-8000-000000008003';
export const FACT = '0193b2c4-0000-7000-8000-000000008004';
export const ACTION = '0193b2c4-0000-7000-8000-000000008005';
export const GROUP = '0193b2c4-0000-7000-8000-000000008006';
export const AT = '2026-11-27T10:00:00+00:00';
export const fixtureCatalog = {
  spec_hash: 'a'.repeat(64),
  fields: [
    {
      field: 'vehiculos.marca',
      type: { kind: 'text' },
      subject: 'request',
      prompt: 'Marca del vehículo',
    },
  ],
};

const fact = {
  tenant_id: TENANT,
  conversation_id: CONVERSATION,
  fact_id: FACT,
  subject_kind: 'request',
  subject_id: SUBJECT,
  roles: [],
  field: 'vehiculos.marca',
  source_kind: 'customer_message',
  source_origin: null,
  source_reason: null,
  source_group_id: GROUP,
  source_document_id: null,
  question_id: 'Q02',
  version: 1,
  recorded_at: AT,
  confirmed_at: null,
  value_original: 'Nissan',
  value_normalized: { kind: 'text', text: 'Nissan' },
  status: 'DECLARED',
};

const statusRows = [
  {
    tenant_id: TENANT,
    conversation_id: CONVERSATION,
    situation: 'awaiting_customer',
    with_agent_reason: null,
    end_reason: null,
    stage: 'captacion',
    agent_talking: false,
    back_to_capture_on_release: false,
    awaiting_questions: ['Q03'],
    confirmation: 'none',
    review: false,
    customer_whatsapp: null,
    last_customer_message_at: AT,
    service_window_open_until: AT,
    last_turn: 2,
    updated_at: AT,
    assistant_enabled: true,
    consent_pending: false,
    consent_refused: false,
    crm_stage: 'en_proceso',
  },
];

export function fixtureRows(): Partial<Record<PortalViewName, readonly object[]>> {
  return {
    conversation_status: statusRows,
    case_subjects: [
      {
        tenant_id: TENANT,
        conversation_id: CONVERSATION,
        subject_id: SUBJECT,
        subject_kind: 'request',
        roles: [],
      },
    ],
    case_file_facts: [fact],
    case_file_fact_versions: [
      { ...fact, is_current: true, is_retraction: false, evidence_excerpt: null },
    ],
    conversation_pending: [
      {
        tenant_id: TENANT,
        conversation_id: CONVERSATION,
        profile_id: 'P-GNP-I',
        position: 0,
        applies: false,
        not_applying_reason: 'not_configured',
        state: 'PROFILE_NOT_VALIDATED',
        questions: [],
        fields: [],
        assessed_turn: 2,
      },
    ],
    agent_notices: [],
    conversation_messages: [],
    portal_actions: [],
  };
}

export const correction = {
  kind: 'capture_field',
  action_id: ACTION,
  conversation_id: CONVERSATION,
  subject_id: SUBJECT,
  field: 'vehiculos.marca',
  expected_version: 1,
  value: 'Mazda',
};

/** Real adapter and contract parsers; only the HTTP port is fake. No session credentials or services. */
export function fakePortal(
  options: {
    readonly rows?: Partial<Record<PortalViewName, readonly object[]>>;
    readonly response?: (url: URL, init: RequestInit | undefined) => Response | undefined;
  } = {},
): {
  readonly client: PortalClient;
  readonly calls: { readonly url: URL; readonly init: RequestInit | undefined }[];
} {
  const calls: { url: URL; init: RequestInit | undefined }[] = [];
  const dataset = options.rows ?? fixtureRows();
  const fetcher: typeof fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    calls.push({ url, init });
    const override = options.response?.(url, init);
    if (override !== undefined) return Promise.resolve(override);
    if (url.pathname === '/portal/v1/actions')
      return Promise.resolve(
        Response.json({ action_id: ACTION, status: 'pending' }, { status: 202 }),
      );
    if (url.pathname === '/portal/v1/capture-fields')
      return Promise.resolve(Response.json(fixtureCatalog));
    const view = url.pathname.split('/').at(-1);
    const found = Object.entries(dataset).find(([name]) => name === view)?.[1] ?? [];
    const offset = Number(url.searchParams.get('offset'));
    return Promise.resolve(Response.json(found.slice(offset, offset + 200)));
  };
  const config: PortalClientOptions = {
    supabaseUrl: 'https://db.example.com',
    publishableKey: 'synthetic-publishable',
    accessToken: 'synthetic-user-token',
    tenantId: TENANT,
    backendUrl: 'https://backend.example.com',
    bypassSecret: 'synthetic-bypass',
    fetcher,
  };
  return { client: portalClient(config), calls };
}
