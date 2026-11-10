# Connecting Kapso

What is left to go from test mode to real WhatsApp. Facts below come from Kapso's docs (docs.kapso.ai), read 2026-11-09. Anything marked "confirm" was not verified.

```
Agent clicks "Conectar WhatsApp"
   -> our server creates Kapso customer + setup link
   -> agent opens Kapso page, logs in with Facebook, scans QR in WhatsApp Business
   -> Kapso redirects to /whatsapp/listo  (+ project webhook whatsapp.phone_number.created)
   -> we save phone_number_id on whatsapp_connections, status connected

Customer writes on WhatsApp
   -> Kapso POST /api/kapso/webhook  (X-Webhook-Event: whatsapp.message.received)
   -> parseKapsoEvent -> handleInbound -> bot -> kapso channel sendText
```

## 1. Account
- Create a Kapso project. Free plan: 1 number, 2,000 messages a month. Platform plan ($299/month) for many agents and paying Meta through Kapso.
- Put the API key in `KAPSO_API_KEY` (Vercel and `web/.env.local`).

## 2. Connect an agent (`src/lib/whatsapp/kapso-onboarding.ts`)
- Create a customer (Platform API `POST https://api.kapso.ai/platform/v1/customers`, header `X-API-Key`). Store its id in `whatsapp_connections.kapso_customer_id`. Body shape: confirm.
- Create a setup link: `POST https://api.kapso.ai/platform/v1/customers/{customer_id}/setup_links`
  ```json
  { "setup_link": {
      "allowed_connection_types": ["coexistence"],
      "language": "es",
      "success_redirect_url": "<APP_URL>/whatsapp/listo",
      "failure_redirect_url": "<APP_URL>/whatsapp/error"
  } }
  ```
  Optional: `"meta_billing_mode": "partner_managed"` so Kapso pays Meta (cannot change later), `theme_config` for our colors.
- Send the agent to `data.url`.

## 3. Detect the connection
- Success redirect query: `setup_link_id`, `status=completed`, `phone_number_id`, `business_account_id`, `display_phone_number`.
- Do not trust the query alone. Confirm with `GET /platform/v1/customers/{customer_id}/setup_links` (`whatsapp_setup_status: completed`) or the project webhook `whatsapp.phone_number.created` (`phone_number_id`, `customer.id`). Then save `phone_number_id`, `display_phone`, `status = connected`.
- Failure redirect `error_code`: facebook_auth_failed, phone_verification_failed, waba_limit_reached, token_exchange_failed, link_expired, already_used.

## 4. Messages webhook (`src/app/api/kapso/webhook/route.ts`)
- Subscribe each number's webhook to `whatsapp.message.received` and `whatsapp.message.sent`.
- Event name comes in header `X-Webhook-Event`. Deduplicate with `X-Idempotency-Key`.
- Messages the agent types in the WhatsApp Business app arrive with `message.kapso.origin = "business_app"`: the pipeline stores them and pauses the bot for that chat.
- Signature verification: confirm method in Kapso webhook security docs, then set `KAPSO_WEBHOOK_SECRET`.
- Buffered deliveries come as `{ batch: true, data: [...] }`: handle or disable buffering.

## 5. Send messages (`src/lib/whatsapp/kapso.ts`)
- Kapso proxies Meta's Cloud API. Endpoint and auth header: confirm in Kapso docs.
- Free form replies only work within 24 hours of the customer's last message.

## Done when
- A real WhatsApp message reaches `/clientes`, the bot answers on WhatsApp, and a reply typed in the WhatsApp Business app pauses the bot for that chat.
