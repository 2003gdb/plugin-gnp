// Thin client for the Kapso API. Server only: uses KAPSO_API_KEY.
// Docs: https://docs.kapso.ai (Platform API under /platform/v1, Meta proxy under /meta/whatsapp).
import "server-only";

const BASE = "https://api.kapso.ai";

export class KapsoError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function kapsoFetch<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const key = process.env.KAPSO_API_KEY;
  if (!key) throw new KapsoError("Falta KAPSO_API_KEY", 500);

  const res = await fetch(`${BASE}${path}`, {
    method: init.method ?? "GET",
    headers: { "X-API-Key": key, "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  const text = await res.text();
  if (!res.ok) {
    console.error("kapso api", init.method ?? "GET", path, res.status, text.slice(0, 500));
    throw new KapsoError(`Kapso respondió ${res.status}`, res.status);
  }
  return (text ? JSON.parse(text) : {}) as T;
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

/** Subscribes our webhook to one number's message events (Kapso has no project level message webhook). */
export async function createNumberWebhook(phoneNumberId: string, url: string, secret: string): Promise<void> {
  await kapsoFetch(`/platform/v1/whatsapp/phone_numbers/${encodeURIComponent(phoneNumberId)}/webhooks`, {
    method: "POST",
    body: {
      whatsapp_webhook: {
        url,
        secret_key: secret,
        events: ["whatsapp.message.received", "whatsapp.message.sent"],
        active: true,
      },
    },
  });
}

/** Free form text through Kapso's Meta proxy. Only works inside the 24 hour customer service window. */
export async function sendTextMessage(phoneNumberId: string, to: string, body: string): Promise<string | undefined> {
  const res = await kapsoFetch<{ messages?: { id: string }[] }>(
    `/meta/whatsapp/v24.0/${encodeURIComponent(phoneNumberId)}/messages`,
    { method: "POST", body: { messaging_product: "whatsapp", to, type: "text", text: { body } } },
  );
  return res.messages?.[0]?.id;
}
