---
name: product-goal
description: plugin-gnp's source of truth for what the app is for and how it should work, written only from the owner's own words. Load at the start of every task in this repo, before planning, coding, reviewing or testing, and update it the moment the owner states how the app should work.
---

# plugin-gnp: product goal

The source of truth for **what** plugin-gnp should be. Code, docs and plans follow it. It never follows them.

## Rules for using this file
1. Read it before every task; judge plans, changes and tests against it.
2. Ideal ≠ today: the built app may differ. New work aims here; tell the owner about gaps; never edit this file to match code.
3. Only the owner's words change it: date + short quote + section.
4. Never from assumptions, code, docs or other agents. If something seems missing, ask.
5. Conflicts: replace the entry, keep both dates, tell the owner.
6. Product intent only. Technical choices live in the decision log (`docs/DECISIONS.md`).
7. Session-only instructions do not go here.

## North star (ideal application)
- (2026-11-05, replaced 2026-11-05) The product is the web portal only. Owner: "Se cancela, no hace falta un plugin, solo el portal".
- New north star for the portal: not stated yet. Ask the owner, do not invent one.
- Replaced (2026-11-05): a plugin "my client as an insurance agent can download on his computer" that fills "every single input that the quote needs so that he can just click, click, click and have a thing ready" on the GNP portal.

## Current map: what the app should do now

### Who it is for
- (2026-11-05) The user is the owner's client, "an insurance agent", working in the GNP intermediary portal (https://portalintermediarios.gnp.com.mx/home/dashboard).

### Web portal (CRM)
- (2026-11-05) "a portal web portal ... very simple where he logs in and it works as a crm".
- (2026-11-05) "it should be a web app, not matter window or mac".
- (2026-11-05) "within his account, he can select the client". (What selecting a client leads to, now that the plugin is cancelled, is not stated yet.)

### Importing clients from Excel
- (2026-11-05) His client data lives in Excel today (answer: "excel").
- (2026-11-05) "ones he logs in he just needs to upload his excel, it should not matter how its organized a tool should detect and organize it for us, so he confirms everything".

### Browser plugin and GNP filling
- (2026-11-05, replaced 2026-11-05) Out of scope. Owner: "Se cancela, no hace falta un plugin, solo el portal".
- Replaced (2026-11-05): a Chromium plugin ("lets make chromium") that filled the GNP auto ("auto") quote and policy and stopped "before submission".

### Rollout
- (2026-11-05) "lets just do it on my computer first, tomorrow we'll adapt". First version runs on the owner's computer before it goes to the agent.

## How the goal is measured
- Not defined by the owner yet.

## Change log
- 2026-11-05: created from the owner's statements in the first build session.
- 2026-11-05: owner reviewed and confirmed the north star and map ("yes the north star and map are right").
- 2026-11-05: owner cancelled the plugin ("Se cancela, no hace falta un plugin, solo el portal"). North star replaced and plugin section moved out of scope; the portal's new north star is pending.
