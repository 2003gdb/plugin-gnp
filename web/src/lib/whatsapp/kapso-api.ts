// Thin client for the Kapso API. Server only: uses KAPSO_API_KEY.
// Docs: https://docs.kapso.ai (Platform API under /platform/v1, Meta proxy under /meta/whatsapp).
import "server-only";
import { parseErrorBody } from "./send-errors";

const BASE = "https://api.kapso.ai";
const TIMEOUT_MS = 15_000;
const MAX_RETRY_WAIT_S = 5;

/**
 * A failed Kapso call. `code` is Kapso's flat code ("service_credits_exhausted") or Meta's number (131047);
 * `detail` is the error text. status 0 = no answer (timeout or network).
 */
export class KapsoError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string | number,
    readonly detail?: string,
  ) {
    super(message);
  }
}

type Init = { method?: string; body?: unknown };

export async function kapsoFetch<T>(path: string, init: Init = {}): Promise<T> {
  const key = process.env.KAPSO_API_KEY;
  if (!key) throw new KapsoError("Falta KAPSO_API_KEY", 500);
  const method = init.method ?? "GET";

  for (let attempt = 1; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(`${BASE}${path}`, {
        method,
        headers: { "X-API-Key": key, "Content-Type": "application/json" },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      // No answer. Only reads are safe to repeat: a send may already have gone out.
      if (method === "GET" && attempt === 1) continue;
      const timeout = error instanceof DOMException && error.name === "TimeoutError";
      console.error("kapso api", method, path, timeout ? "timeout" : error);
      throw new KapsoError(timeout ? "Kapso no respondió a tiempo" : "No hubo conexión con Kapso", 0, timeout ? "timeout" : "network");
    }

    const text = await res.text();
    if (res.ok) return (text ? JSON.parse(text) : {}) as T;

    const wait = retryWait(res, method, attempt);
    if (wait !== null) {
      await new Promise((resolve) => setTimeout(resolve, wait));
      continue;
    }
    const { code, detail } = parseErrorBody(text);
    console.error("kapso api", method, path, res.status, code ?? "", text.slice(0, 500));
    throw new KapsoError(`Kapso respondió ${res.status}`, res.status, code, detail);
  }
}

/** Milliseconds to wait before one retry, or null to give up. 429 is never processed, so it is safe for sends too. */
function retryWait(res: Response, method: string, attempt: number): number | null {
  if (attempt > 1) return null;
  if (res.status === 429) {
    const seconds = Number(res.headers.get("retry-after") ?? "1");
    return Number.isFinite(seconds) && seconds <= MAX_RETRY_WAIT_S ? Math.max(seconds, 0.5) * 1000 : null;
  }
  if (method === "GET" && res.status >= 500) return 500;
  return null;
}

// ---------------------------------------------------------------- typed calls used by the portal

export type KapsoCustomer = { id: string; name: string; external_customer_id: string | null };
export type KapsoSetupLink = { id: string; url: string; status: string; whatsapp_setup_status?: string };
export type KapsoPhoneNumber = {
  phone_number_id: string;
  display_phone_number?: string;
  customer_id?: string;
  status?: string;
};
type KapsoWebhook = { id: string; url: string; phone_number_id?: string | null };

/** Message events for one number. `failed` marks replies that WhatsApp could not deliver. */
const NUMBER_EVENTS = ["whatsapp.message.received", "whatsapp.message.sent", "whatsapp.message.failed"];
/** Number health for the whole project (payload v2 only). */
const PROJECT_EVENTS = [
  "whatsapp.phone_number.disconnected",
  "whatsapp.phone_number.reconnected",
  "whatsapp.phone_number.offboarded",
  "whatsapp.phone_number.deleted",
  "whatsapp.account.disabled",
  "whatsapp.account.restricted",
  "whatsapp.account.reinstated",
];

export async function createCustomer(name: string, externalId: string): Promise<KapsoCustomer> {
  const res = await kapsoFetch<{ data: KapsoCustomer }>("/platform/v1/customers", {
    method: "POST",
    body: { customer: { name, external_customer_id: externalId } },
  });
  return res.data;
}

export async function createSetupLink(customerId: string, setupLink: Record<string, unknown>): Promise<KapsoSetupLink> {
  const res = await kapsoFetch<{ data: KapsoSetupLink }>(`/platform/v1/customers/${customerId}/setup_links`, {
    method: "POST",
    body: { setup_link: setupLink },
  });
  return res.data;
}

export async function listCustomerNumbers(customerId: string): Promise<KapsoPhoneNumber[]> {
  const q = new URLSearchParams({ customer_id: customerId });
  const res = await kapsoFetch<{ data: KapsoPhoneNumber[] }>(`/platform/v1/whatsapp/phone_numbers?${q}`);
  return res.data ?? [];
}

/** Subscribes our webhook to one number's message events. Reuses an existing one so retries never duplicate it. */
export async function ensureNumberWebhook(phoneNumberId: string, url: string, secret: string): Promise<void> {
  const base = `/platform/v1/whatsapp/phone_numbers/${encodeURIComponent(phoneNumberId)}/webhooks`;
  const q = new URLSearchParams({ url_contains: new URL(url).host, per_page: "100" });
  const existing = (await kapsoFetch<{ data?: KapsoWebhook[] }>(`${base}?${q}`)).data?.find((w) => w.url === url);
  const whatsapp_webhook = { url, secret_key: secret, events: NUMBER_EVENTS, active: true };
  if (existing) await kapsoFetch(`${base}/${existing.id}`, { method: "PATCH", body: { whatsapp_webhook } });
  else await kapsoFetch(base, { method: "POST", body: { whatsapp_webhook } });
}

/** One project webhook for disconnect / reconnect events of every number. Created once, updated after that. */
export async function ensureProjectWebhook(url: string, secret: string): Promise<void> {
  const base = "/platform/v1/whatsapp/webhooks";
  const list = await kapsoFetch<{ data?: KapsoWebhook[] }>(`${base}?kind=kapso&per_page=100`);
  const existing = list.data?.find((w) => !w.phone_number_id && w.url === url);
  const whatsapp_webhook = { url, secret_key: secret, events: PROJECT_EVENTS, active: true, payload_version: "v2" };
  if (existing) await kapsoFetch(`${base}/${existing.id}`, { method: "PATCH", body: { whatsapp_webhook } });
  else await kapsoFetch(base, { method: "POST", body: { whatsapp_webhook } });
}

/** Meta's view of the number: CONNECTED, DISCONNECTED or UNKNOWN (Kapso caches it for 3 minutes). */
export async function getNumberConnection(phoneNumberId: string): Promise<"CONNECTED" | "DISCONNECTED" | "UNKNOWN"> {
  const res = await kapsoFetch<{ checks?: { phone_number_connection?: { details?: { status?: string } } } }>(
    `/platform/v1/whatsapp/phone_numbers/${encodeURIComponent(phoneNumberId)}/health`,
  );
  const status = res.checks?.phone_number_connection?.details?.status;
  return status === "CONNECTED" || status === "DISCONNECTED" ? status : "UNKNOWN";
}

/** Free form text through Kapso's Meta proxy. Only works inside the 24 hour customer service window. */
export async function sendTextMessage(phoneNumberId: string, to: string, body: string): Promise<string | undefined> {
  const res = await kapsoFetch<{ messages?: { id: string }[] }>(
    `/meta/whatsapp/v24.0/${encodeURIComponent(phoneNumberId)}/messages`,
    { method: "POST", body: { messaging_product: "whatsapp", to, type: "text", text: { body } } },
  );
  return res.messages?.[0]?.id;
}
