# Asistente de seguros

Portal for insurance agents. Each agent signs up, connects their WhatsApp Business number, and a bot answers their customers and fills a CRM.

```
Agent  -> /registro -> /bienvenida (connect WhatsApp, try the bot) -> /clientes (CRM)
Customer on WhatsApp -> Kapso -> /api/kapso/webhook -+
Test chat in portal  ------> /api/simulador --------+-> handleInbound -> bot -> reply
```

## Run locally
Needs Node 22+, Docker and the Supabase CLI.

```bash
cd web
npm install
npm run db:start      # local Supabase on ports 553xx, applies migrations
cp .env.example .env.local   # fill keys from `npx supabase status`
npm run dev           # http://localhost:3000
```

Without `KAPSO_API_KEY` the app runs in test mode: "Conectar WhatsApp" fakes the connection and the bot is tried in the portal's test chat.

## Layout
- `web/src/app` pages: `(auth)` login and sign up, `(onboarding)/bienvenida`, `(app)` CRM, settings, test chat; `api/` simulator and Kapso webhook.
- `web/src/lib/inbox` message pipeline. `web/src/lib/bot` the bot (swap in `bot/index.ts`). `web/src/lib/whatsapp` channels and Kapso.
- `web/supabase/migrations` database schema. After changing it: `npm run db:reset` then `npm run db:types`.
- `docs/KAPSO.md` what is left to connect real WhatsApp. `docs/DECISIONS.md` technical decisions.

## Checks
```bash
npm run typecheck && npm run lint && npm test && npm run build
```
