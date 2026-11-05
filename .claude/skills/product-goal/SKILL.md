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
- (2026-11-05) A plugin "my client as an insurance agent can download on his computer" that helps "use the GNP portal to automate the process of filling out a quotation and filling out a policy for a client".
- (2026-11-05) He selects the client and "the browser will automate and fill every single input that the quote needs so that he can just click, click, click and have a thing ready."

## Current map: what the app should do now

### Who it is for
- (2026-11-05) The user is the owner's client, "an insurance agent", working in the GNP intermediary portal (https://portalintermediarios.gnp.com.mx/home/dashboard).

### Web portal (CRM)
- (2026-11-05) "a portal web portal ... very simple where he logs in and it works as a crm".
- (2026-11-05) "it should be a web app, not matter window or mac".
- (2026-11-05) "within his account, he can select the client" and that selection drives the filling.

### Importing clients from Excel
- (2026-11-05) His client data lives in Excel today (answer: "excel").
- (2026-11-05) "ones he logs in he just needs to upload his excel, it should not matter how its organized a tool should detect and organize it for us, so he confirms everything".

### Browser plugin and GNP filling
- (2026-11-05) Insurance line to support first is "auto".
- (2026-11-05) Covers both the quotation and the policy: "filling out a quotation and filling out a policy for a client".
- (2026-11-05) It fills everything and stops "before submission". The agent does the final submit himself.
- (2026-11-05) Browser target for now is Chromium: "lets make chromium". Owner expects the agent "might use other types of browsers" later.

### Rollout
- (2026-11-05) "lets just do it on my computer first, tomorrow we'll adapt". First version runs on the owner's computer before it goes to the agent.

## How the goal is measured
- Not defined by the owner yet.

## Change log
- 2026-11-05: created from the owner's statements in the first build session.
- 2026-11-05: owner reviewed and confirmed the north star and map ("yes the north star and map are right").
