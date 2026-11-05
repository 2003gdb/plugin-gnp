# plugin-gnp

Before any task, load the `product-goal` skill (`.claude/skills/product-goal/SKILL.md`). It is the source of truth for what this app should do. It changes only when the owner states how the app should work.

Technical decisions live in `docs/DECISIONS.md`.

## Layout
- `web/` Next.js CRM (login, Excel import, clients, API for the extension). See `web/AGENTS.md` before touching Next.js code.
- `extension/` Chromium extension (Manifest V3) that fills the GNP portal forms.
