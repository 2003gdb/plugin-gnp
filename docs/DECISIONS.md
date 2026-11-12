# Decision log

Technical decisions. Product intent lives in `.claude/skills/product-goal/SKILL.md`.

| Date | Decision | Why | Decided by |
|---|---|---|---|
| 2026-11-05 | Web app in Next.js | "a portal web portal on nextjs is fine" | Owner |
| 2026-11-09 | New app from scratch in `web/`; old SQLite CRM, Chrome extension and samples removed (kept in git history) | Product changed to a WhatsApp bot portal | Owner |
| 2026-11-09 | Supabase for database and auth, Vercel for hosting | Owner sets both up | Owner |
| 2026-11-09 | Email and password login today; Google and email code later | "por hoy hagamos nada mas" email and password | Owner |
| 2026-11-09 | WhatsApp through Kapso (Meta Solution Partner) with coexistence | Agent keeps using the WhatsApp Business app on the same number; no Tech Provider approval needed to start; Kapso can pay Meta and we bill agents | Owner |
| 2026-11-09 | Test bot lives inside the portal (`src/lib/bot`) behind a `BotEngine` interface | Teammate replaces it with the real bot by changing one file | Owner |
| 2026-11-09 | One message pipeline (`handleInbound`) for the in-portal test chat and the Kapso webhook | What is tested in the portal is what runs on WhatsApp | Claude |
| 2026-11-09 | Test mode when `KAPSO_API_KEY` is empty: "Conectar WhatsApp" fakes a connection | The whole flow can be tried before Kapso is wired | Claude |
| 2026-11-09 | Row level security on every table; webhooks use the service key and always filter by agent | Many agents share one database | Claude |
| 2026-11-09 | `cacheComponents` off | Almost every page reads the session cookie | Claude |
| 2026-11-09 | Local Supabase on ports 553xx | 543xx is used by another local project | Claude |
| 2026-11-11 | Bot step saved with an optimistic lock (`contacts.bot_version`), undone when its reply could not be sent | Two quick messages must not race; a failed reply must not move the bot ahead. No queue needed | Claude |
| 2026-11-11 | Failed sends stay in the thread as `messages.status = 'failed'` with a plain Spanish reason | The webhook answers Kapso before sending, so a failure is otherwise invisible | Claude |
| 2026-11-11 | Photos, audio, stickers etc. are stored as notes and never reach the bot; `history_sync` and reactions are ignored | Media text was saved as answers; old imported chats must not be answered | Claude |
| 2026-11-11 | Number health from a Kapso project webhook plus a live check on Ajustes | Coexistence numbers drop (14 days without opening the app, new phone); the portal showed "Conectado" forever | Claude |
