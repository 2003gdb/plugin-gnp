// Thin client for the Kapso API. Server only: uses KAPSO_API_KEY.
// Docs: https://docs.kapso.ai (Platform API under /platform/v1, Meta proxy under /meta/whatsapp).
import 'server-only';
import { z } from 'zod';
import { kapsoApiKey } from '@/lib/env';
import { logger } from '@/platform/logger';
import { parseErrorBody } from './send-errors';

const BASE = 'https://api.kapso.ai';
const TIMEOUT_MS = 15_000;
const MAX_RETRY_WAIT_S = 5;

interface KapsoErrorInfo {
  status: number;
  code?: string | number | undefined;
  detail?: string | undefined;
}

/**
 * A failed Kapso call. `code` is Kapso's flat code ("service_credits_exhausted") or Meta's number (131047);
 * `detail` is the error text. status 0 = no answer (timeout or network).
 */
export class KapsoError extends Error {
  readonly status: number;
  readonly code: string | number | undefined;
  readonly detail: string | undefined;

  constructor(message: string, info: KapsoErrorInfo) {
    super(message);
    this.status = info.status;
    this.code = info.code;
    this.detail = info.detail;
  }
}

interface Init {
  method?: string;
  body?: unknown;
}

interface Call {
  path: string;
  method: string;
  key: string;
  body: unknown;
}

/** Calls Kapso and checks the answer against `schema`. Reads retry once on no answer or a 5xx; 429 retries once. */
export async function kapsoFetch<T>(
  path: string,
  schema: z.ZodType<T>,
  init: Init = {},
): Promise<T> {
  const key = kapsoApiKey();
  if (key === undefined) throw new KapsoError('Falta KAPSO_API_KEY', { status: 500 });
  const call: Call = { path, method: init.method ?? 'GET', key, body: init.body };

  for (let attempt = 1; ; attempt++) {
    const res = await send(call, attempt);
    if (res === null) continue;
    const text = await res.text();
    if (res.ok) return readBody(call, { status: res.status, text }, schema);

    const wait = retryWait(res, call.method, attempt);
    if (wait !== null) {
      await new Promise((resolve) => setTimeout(resolve, wait));
      continue;
    }
    const { code, detail } = parseErrorBody(text);
    logger.error('kapso_api_error', {
      method: call.method,
      path,
      status: res.status,
      code: code ?? '',
      response: text.slice(0, 500),
    });
    throw new KapsoError(`Kapso respondió ${String(res.status)}`, {
      status: res.status,
      code,
      detail,
    });
  }
}

/** The response, or null to try again. No answer is only retried for reads: a send may already have gone out. */
async function send(call: Call, attempt: number): Promise<Response | null> {
  try {
    return await fetch(`${BASE}${call.path}`, {
      method: call.method,
      headers: { 'X-API-Key': call.key, 'Content-Type': 'application/json' },
      body: call.body === undefined ? null : JSON.stringify(call.body),
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    if (call.method === 'GET' && attempt === 1) return null;
    const timeout = error instanceof DOMException && error.name === 'TimeoutError';
    logger.error('kapso_api_no_answer', {
      method: call.method,
      path: call.path,
      cause: timeout ? 'timeout' : error,
    });
    throw new KapsoError(timeout ? 'Kapso no respondió a tiempo' : 'No hubo conexión con Kapso', {
      status: 0,
      code: timeout ? 'timeout' : 'network',
    });
  }
}

function readBody<T>(
  call: Call,
  answer: { status: number; text: string },
  schema: z.ZodType<T>,
): T {
  const json: unknown = answer.text === '' ? {} : JSON.parse(answer.text);
  const parsed = schema.safeParse(json);
  if (parsed.success) return parsed.data;
  logger.error('kapso_api_unexpected_response', {
    method: call.method,
    path: call.path,
    issues: parsed.error.issues.map((issue) => issue.path.join('.')),
  });
  throw new KapsoError('Kapso respondió algo inesperado', {
    status: answer.status,
    code: 'invalid_response',
  });
}

/** Milliseconds to wait before one retry, or null to give up. 429 is never processed, so it is safe for sends too. */
function retryWait(res: Response, method: string, attempt: number): number | null {
  if (attempt > 1) return null;
  if (res.status === 429) {
    const seconds = Number(res.headers.get('retry-after') ?? '1');
    return Number.isFinite(seconds) && seconds <= MAX_RETRY_WAIT_S
      ? Math.max(seconds, 0.5) * 1000
      : null;
  }
  if (method === 'GET' && res.status >= 500) return 500;
  return null;
}

// ---------------------------------------------------------------- typed calls used by the portal

// Only the fields the portal reads are required, so a change in a field it never uses cannot break
// connecting a number.
const customerSchema = z.object({
  id: z.string(),
  name: z.string().optional().catch(undefined),
  external_customer_id: z.string().nullable().catch(null),
});
const setupLinkSchema = z.object({
  id: z.string().optional().catch(undefined),
  url: z.string(),
  status: z.string().optional().catch(undefined),
  whatsapp_setup_status: z.string().optional().catch(undefined),
});
const phoneNumberSchema = z.object({
  phone_number_id: z.string(),
  display_phone_number: z.string().optional().catch(undefined),
  customer_id: z.string().optional().catch(undefined),
  status: z.string().optional().catch(undefined),
});
const webhookSchema = z.object({
  id: z.string(),
  url: z.string(),
  phone_number_id: z.string().nullish(),
});
const webhookListSchema = z.object({ data: z.array(webhookSchema).optional() });

export type KapsoCustomer = z.infer<typeof customerSchema>;
export type KapsoSetupLink = z.infer<typeof setupLinkSchema>;
export type KapsoPhoneNumber = z.infer<typeof phoneNumberSchema>;

const centralWebhookSchema = z.object({
  id: z.string().min(1),
  url: z.url(),
  kind: z.enum(['meta', 'kapso']),
  active: z.boolean(),
  phone_number_id: z.string().nullish(),
});
const centralWebhookListSchema = z.object({
  data: z.array(centralWebhookSchema),
  meta: z.object({ page: z.int().positive(), total_pages: z.int().nonnegative() }),
});
type CentralWebhook = z.infer<typeof centralWebhookSchema>;
type CentralWebhookPage = z.infer<typeof centralWebhookListSchema>;

function centralReceiverNotReady(): KapsoError {
  return new KapsoError('La recepción central del asistente necesita revisión.', {
    status: 409,
    code: 'central_receiver_not_ready',
  });
}

function validCentralPage(
  page: CentralWebhookPage,
  expected: {
    readonly page: number;
    readonly total: number | undefined;
    readonly phoneNumberId: string;
  },
): boolean {
  return (
    page.meta.page === expected.page &&
    page.meta.total_pages >= expected.page &&
    page.meta.total_pages <= 100 &&
    (expected.total === undefined || page.meta.total_pages === expected.total) &&
    page.data.every(
      (hook) => hook.phone_number_id == null || hook.phone_number_id === expected.phoneNumberId,
    )
  );
}

async function numberWebhooks(phoneNumberId: string): Promise<readonly CentralWebhook[]> {
  const base = `/platform/v1/whatsapp/phone_numbers/${encodeURIComponent(phoneNumberId)}/webhooks`;
  const hooks: CentralWebhook[] = [];
  let total = 1;
  let expectedTotal: number | undefined;
  for (let page = 1; page <= total; page++) {
    const body = await kapsoFetch(
      `${base}?per_page=100&page=${String(page)}`,
      centralWebhookListSchema,
    );
    if (!validCentralPage(body, { page, total: expectedTotal, phoneNumberId }))
      throw centralReceiverNotReady();
    total = body.meta.total_pages;
    expectedTotal = total;
    hooks.push(...body.data);
  }
  if (new Set(hooks.map((hook) => hook.id)).size !== hooks.length) throw centralReceiverNotReady();
  return hooks;
}
/** Number health for the whole project (payload v2 only). */
const PROJECT_EVENTS = [
  'whatsapp.phone_number.disconnected',
  'whatsapp.phone_number.reconnected',
  'whatsapp.phone_number.offboarded',
  'whatsapp.phone_number.deleted',
  'whatsapp.account.disabled',
  'whatsapp.account.restricted',
  'whatsapp.account.reinstated',
];

export async function createCustomer(name: string, externalId: string): Promise<KapsoCustomer> {
  const res = await kapsoFetch('/platform/v1/customers', z.object({ data: customerSchema }), {
    method: 'POST',
    body: { customer: { name, external_customer_id: externalId } },
  });
  return res.data;
}

export async function createSetupLink(
  customerId: string,
  setupLink: Record<string, unknown>,
): Promise<KapsoSetupLink> {
  const res = await kapsoFetch(
    `/platform/v1/customers/${customerId}/setup_links`,
    z.object({ data: setupLinkSchema }),
    { method: 'POST', body: { setup_link: setupLink } },
  );
  return res.data;
}

export async function listCustomerNumbers(customerId: string): Promise<KapsoPhoneNumber[]> {
  const q = new URLSearchParams({ customer_id: customerId });
  const res = await kapsoFetch(
    `/platform/v1/whatsapp/phone_numbers?${q.toString()}`,
    z.object({ data: z.array(phoneNumberSchema).optional() }),
  );
  return res.data ?? [];
}

/** Read-only gate. Provisioning/cutover belongs to the operator; this does not attest a signing secret. */
export async function assertCentralNumberWebhook(
  phoneNumberId: string,
  url: string,
): Promise<void> {
  const hooks = await numberWebhooks(phoneNumberId);
  const matching = hooks.filter((hook) => hook.url === url);
  const [central] = matching;
  if (
    matching.length !== 1 ||
    central?.kind !== 'meta' ||
    !central.active ||
    hooks.some((hook) => hook.active && hook.url !== url)
  )
    throw centralReceiverNotReady();
}

/** One project webhook for disconnect / reconnect events of every number. Created once, updated after that. */
export async function ensureProjectWebhook(url: string, secret: string): Promise<void> {
  const base = '/platform/v1/whatsapp/webhooks';
  const list = await kapsoFetch(`${base}?kind=kapso&per_page=100`, webhookListSchema);
  const existing = list.data?.find((w) => (w.phone_number_id ?? '') === '' && w.url === url);
  const whatsapp_webhook = {
    url,
    secret_key: secret,
    events: PROJECT_EVENTS,
    active: true,
    payload_version: 'v2',
  };
  await saveWebhook(base, existing, whatsapp_webhook);
}

/** Updates the webhook when it exists, else creates it. */
async function saveWebhook(
  base: string,
  existing: { id: string } | undefined,
  whatsapp_webhook: Record<string, unknown>,
): Promise<void> {
  if (existing === undefined)
    await kapsoFetch(base, z.unknown(), { method: 'POST', body: { whatsapp_webhook } });
  else
    await kapsoFetch(`${base}/${existing.id}`, z.unknown(), {
      method: 'PATCH',
      body: { whatsapp_webhook },
    });
}

// Lenient like the rest of the health check: an answer of another shape means UNKNOWN.
const healthSchema = z
  .object({
    checks: z
      .object({
        phone_number_connection: z
          .object({ details: z.object({ status: z.string().optional() }).optional() })
          .optional(),
      })
      .optional(),
  })
  .catch({});

/** Meta's view of the number: CONNECTED, DISCONNECTED or UNKNOWN (Kapso caches it for 3 minutes). */
export async function getNumberConnection(
  phoneNumberId: string,
): Promise<'CONNECTED' | 'DISCONNECTED' | 'UNKNOWN'> {
  const res = await kapsoFetch(
    `/platform/v1/whatsapp/phone_numbers/${encodeURIComponent(phoneNumberId)}/health`,
    healthSchema,
  );
  const status = res.checks?.phone_number_connection?.details?.status;
  return status === 'CONNECTED' || status === 'DISCONNECTED' ? status : 'UNKNOWN';
}

// The message already went out: an answer of another shape only loses its id, it is not a failure.
const sentSchema = z
  .object({ messages: z.array(z.object({ id: z.string() })).optional() })
  .catch({});

/** Free form text through Kapso's Meta proxy. Only works inside the 24 hour customer service window. */
export async function sendTextMessage(
  phoneNumberId: string,
  to: string,
  body: string,
): Promise<string | undefined> {
  const res = await kapsoFetch(
    `/meta/whatsapp/v24.0/${encodeURIComponent(phoneNumberId)}/messages`,
    sentSchema,
    { method: 'POST', body: { messaging_product: 'whatsapp', to, type: 'text', text: { body } } },
  );
  return res.messages?.[0]?.id;
}
