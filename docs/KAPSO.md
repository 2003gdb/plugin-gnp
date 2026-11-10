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
      create Kapso customer (once) + setup link (coexistence, es, Kapso pays Meta)
   -> agent on Kapso page: Facebook login, number, QR in WhatsApp Business
   -> Kapso redirects to /whatsapp/listo?phone_number_id=...
   -> completeKapsoConnection: confirm number belongs to the agent's customer (Kapso API),
      create that number's webhook -> /api/kapso/webhook, save phone_number_id

Customer writes on WhatsApp
   -> Kapso POST /api/kapso/webhook  (X-Webhook-Signature HMAC SHA256, X-Webhook-Event)
   -> parseKapsoDelivery -> handleInbound -> bot -> kapsoChannel.sendText (Meta proxy)
Agent writes from WhatsApp Business app
   -> whatsapp.message.sent with origin business_app -> bot pauses for that chat
```

## Turn it on
1. Kapso dashboard > Integrations > API keys: create a project API key. Put it in `KAPSO_API_KEY` (Vercel env and `web/.env.local`). Never commit it.
2. Make up a long random `KAPSO_WEBHOOK_SECRET` (for example `openssl rand -hex 32`). Same two places.
3. `APP_URL` must be the public HTTPS URL (Vercel). Kapso redirects there and posts webhooks there; localhost does not work.
4. Add Kapso credits if you keep `meta_billing_mode: "partner_managed"` (first 1,000 service messages per number per month are free from Meta).
5. Deploy. In the portal: sign up, "Conectar WhatsApp", finish the Kapso page with a WhatsApp Business number.

With `KAPSO_API_KEY` empty the portal stays in test mode (fake connection, in-portal chat).

## API calls used (`src/lib/whatsapp/kapso-api.ts`, header `X-API-Key`)
- `POST /platform/v1/customers` `{ customer: { name, external_customer_id: agent.id } }`
- `POST /platform/v1/customers/{id}/setup_links` `{ setup_link: { allowed_connection_types, language, meta_billing_mode, success_redirect_url, failure_redirect_url } }` -> `data.url`
- `GET /platform/v1/whatsapp/phone_numbers?customer_id=...` -> confirm `phone_number_id`
- `POST /platform/v1/whatsapp/phone_numbers/{phone_number_id}/webhooks` `{ whatsapp_webhook: { url, secret_key, events: [received, sent], active } }`. Message webhooks are per number; project webhooks carry no messages.
- `POST /meta/whatsapp/v24.0/{phone_number_id}/messages` `{ messaging_product, to, type: "text", text: { body } }`

## Still to check with a real number
- Mexican numbers: does `message.from` arrive as `52` + 10 digits or `521` + 10? Manual CRM contacts use `52` + 10. If WhatsApp sends `521`, normalize in `parseKapsoEvent`.
- Replies after 24 hours without a customer message fail (needs an approved template).
- Reconnect flow: setup link with `reconnect_phone_number` (not built).
