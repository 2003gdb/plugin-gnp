# plugin-gnp

Before any task, load the `product-goal` skill (workspace root: `../.claude/skills/product-goal/SKILL.md`). It is the source of truth for what this app should do. It changes only when the owner states how the app should work.

Technical decisions live in `docs/portal/README.md`. Kapso integration steps live in `docs/portal/kapso.md`.

## Layout
- `web/` Next.js 16 portal on Supabase: agent sign up, WhatsApp connection, CRM, message pipeline and test bot. See `web/AGENTS.md` before touching Next.js code.
- `web/supabase/` local Supabase config and migrations.
