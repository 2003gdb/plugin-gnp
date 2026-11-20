# Kapso

How the portal connects agents' WhatsApp through Kapso. Facts from docs.kapso.ai, read 2026-11-09.
Project: "Insurance Agents" (Free plan). Free plan allows "Use Kapso credits" billing and coexistence (seen in the dashboard).

## Number options
- **Coexistence (priority, product goal).** Agent's own number, already active in the WhatsApp Business app. Bot and app share it; agent replies from the phone.
- **Kapso US number (Instant setup).** Digital, no SIM, so no coexistence ever (Kapso support: "Instant Setup numbers also cannot switch to coexistence"). Agent would reply from Kapso inbox or the portal. Free plan: 1 free number per user, released after 30 days without production messages. Paid: Pro $25/mo with 3 numbers, then $10 each (kapso.com/pricing, 2026-11-09).
- **Sandbox (testing only).** Shared Kapso number, already in the project (`phone_number_id` 597907523413541). Text it from a registered personal WhatsApp; no templates; replies cost Kapso credits.

```
Agent clicks "Conectar WhatsApp"          (src/app/actions/whatsapp.ts)
   -> startKapsoConnection                (src/lib/whatsapp/kapso-onboarding.ts)
      create Kapso customer (once) + setup link (coexistence, es, agent pays Meta)
   -> agent on Kapso page: Facebook login, number, QR in WhatsApp Business
   -> Kapso redirects to /whatsapp/listo?phone_number_id=...
   -> completeKapsoConnection: confirm number belongs to the agent's customer (Kapso API),
      create that number's webhook -> /api/kapso/webhook, save phone_number_id

Customer writes on WhatsApp
   -> Kapso POST /api/kapso/webhook  (X-Webhook-Signature HMAC SHA256, X-Webhook-Event)
   -> parseKapsoDelivery -> handleInbound -> bot -> kapsoChannel.sendText (Meta proxy)
   photo / audio / sticker -> stored as a note, bot skipped. history_sync and reactions ignored.
   send fails -> reply stored as failed (red in CRM), bot step undone
Agent writes from WhatsApp Business app
   -> whatsapp.message.sent with origin business_app -> bot pauses for that chat
WhatsApp could not deliver a reply
   -> whatsapp.message.failed -> message marked failed with the reason

Number drops (14 days without opening the app, new phone, Meta block)
   -> Kapso project webhook POST /api/kapso/project-webhook (v2) -> status disconnected + reason
   -> red banner on every page; "Reconectar" uses a reconnect link for the same number
   Ajustes also asks Kapso /health live, in case a webhook was missed
Agent finished Kapso's page but never came back
   -> Bienvenida / Ajustes find the number in Kapso and finish the connection
```

## Turn it on
1. Kapso dashboard > Integrations > API keys: create a project API key. Put it in `KAPSO_API_KEY` (Vercel env and `web/.env.local`). Never commit it.
2. Make up a long random `KAPSO_WEBHOOK_SECRET` (for example `openssl rand -hex 32`). Same two places.
3. `APP_URL` must be the public HTTPS URL (Vercel). Kapso redirects there and posts webhooks there; localhost does not work.
4. Setup links use `meta_billing_mode: "customer_managed"` (Erick's ADR 0009): each agent pays Meta directly. A payment method in Meta Billing Hub is only needed for template sends; replies to customers who wrote first work without it. Fixed per number, cannot change later; `partner_managed` would tie the number to Kapso's credit line.
5. Deploy. In the portal: sign up, "Conectar WhatsApp", finish the Kapso page with a WhatsApp Business number.

With `KAPSO_API_KEY` empty the portal stays in test mode (fake connection, in-portal chat).

## API calls used (`src/lib/whatsapp/kapso-api.ts`, header `X-API-Key`)
- `POST /platform/v1/customers` `{ customer: { name, external_customer_id: agent.id } }`
- `POST /platform/v1/customers/{id}/setup_links` `{ setup_link: { allowed_connection_types, language, meta_billing_mode, success_redirect_url, failure_redirect_url } }` -> `data.url`
- `GET /platform/v1/whatsapp/phone_numbers?customer_id=...` -> confirm `phone_number_id`
- `GET` then `PATCH` or `POST /platform/v1/whatsapp/phone_numbers/{phone_number_id}/webhooks` `{ whatsapp_webhook: { url, secret_key, events: [received, sent, failed], active } }`. Message webhooks are per number; reused, never duplicated.
- `GET` then `PATCH` or `POST /platform/v1/whatsapp/webhooks` (no phone_number_id, `payload_version: "v2"`): one project webhook for `phone_number.disconnected|reconnected|offboarded|deleted` and `account.disabled|restricted|reinstated`. Created when an agent starts connecting.
- `GET /platform/v1/whatsapp/phone_numbers/{phone_number_id}/health` -> `checks.phone_number_connection.details.status` (CONNECTED / DISCONNECTED / UNKNOWN), cached 3 min by Kapso.
- Setup link with `reconnect_phone_number: "+52..."` when the number was disconnected; 422 means Kapso lost the config, so a normal link is used.
- `POST /meta/whatsapp/v24.0/{phone_number_id}/messages` `{ messaging_product, to, type: "text", text: { body } }`

## Still to check with a real number
- Mexican numbers: does `message.from` arrive as `52` + 10 digits or `521` + 10? Manual CRM contacts use `52` + 10. If WhatsApp sends `521`, normalize in `parseKapsoEvent`.
- Replies after 24 hours without a customer message fail (needs an approved template).
- Reconnect link and the project webhook events have not run against a real number yet.
- Whether Kapso sends `history_sync` messages as `whatsapp.message.received` (we ignore them either way).

Failure map with every known problem and fix: https://claude.ai/artifact/YFY8rCgsdX7YYNZN2GRZkk (private, owner's account).

Agents with no Meta business, website or WhatsApp Business app (César's failed connection, 2026-11-12): [AGENT-ONBOARDING.md](AGENT-ONBOARDING.md).
