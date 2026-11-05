# Decision log

Technical decisions. Product intent lives in `.claude/skills/product-goal/SKILL.md`.

| Date | Decision | Why | Decided by |
|---|---|---|---|
| 2026-11-05 | CRM web app in Next.js | "a portal web portal on nextjs is fine" | Owner |
| 2026-11-05 | Extension for Chromium browsers first (Manifest V3) | "lets make chromium". One build covers Chrome, Edge and Brave, about 93% of desktop browsers in Mexico | Owner |
| 2026-11-05 | Runs locally first | "lets just do it on my computer first" | Owner |
| 2026-11-05 | SQLite through Node's built-in `node:sqlite` | No native packages to compile, single file to back up. Client and vehicle fields stored as JSON so the field catalog can grow without migrations | Claude |
| 2026-11-05 | Own session cookie (JWT via `jose`) and scrypt passwords | Small surface, no external auth service needed for one agent | Claude |
| 2026-11-05 | Extension talks to the CRM with a per-computer API key | Works for localhost and a future online CRM, revocable from the CRM | Claude |
| 2026-11-05 | Fields matched by meaning (labels, `formcontrolname`), plus "teach a field" | GNP portal is Angular 18 + Material: ids are auto-generated and input names carry a timestamp, so fixed selectors would break | Claude |
| 2026-11-05 | Extension never clicks buttons except option toggles; never presses Enter | Owner wants it to stop before submission; the agent submits | Owner + Claude |
| 2026-11-05 | Field catalog served by the CRM (`/api/ext/campos`) | Labels can be tuned without shipping a new extension | Claude |
| 2026-11-05 | Excel detection is rule based; Claude review is optional | Works offline and free; the AI button helps with odd sheets when a key is configured | Claude |
| 2026-11-05 | `.xls` (Excel 97) not supported | The maintained npm reader (`exceljs`) reads `.xlsx` only; SheetJS's current build is not on npm | Claude |
