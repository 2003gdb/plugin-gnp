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
- (2026-11-09) A WhatsApp bot that runs the question flow for auto insurance quotes, "escalable para diferentes agentes", and that "tiene que funcionar específicamente bien para César", the first client.
- (2026-11-09) Everything happens "through our portal and automatic without us acting as a consultancy". Owner: "todo lo puede hacer la gente de seguros automáticamente".
- (2026-11-05) The product is the web portal only. Owner: "Se cancela, no hace falta un plugin, solo el portal".
- Replaced (2026-11-05): a plugin that filled every input of the GNP quote so the agent could "just click, click, click".

## Current map: what the app should do now

### Who it is for
- (2026-11-05) Insurance agents, starting with the owner's client César. Agents are people "que en general no es muy tecnológica" (2026-11-09).

### Onboarding
- (2026-11-09) "un sitio súper minimalista con la menor cantidad de texto posible" that captures the agent's flow "con la menor cantidad de clics posible, siguiendo las mejores prácticas de la industria".
- (2026-11-09) The agent creates their account and connects their WhatsApp Business inside the portal.
- (2026-11-09) Login: ideally Google or a code by email; "por hoy" email and password.
- (2026-11-09) No third party portals for the agent: "ningún portal de 360 Dialog". Steps on Meta's side should stay inside our app where possible ("si se puede en nuestra app mejor, que no entre a business.facebook.com").
- (2026-11-11) Sharing old chats when connecting (Meta's "Share all chats / Don't share chats"): "Agent decides". The portal explains both and recommends neither.

### WhatsApp number
- (2026-11-09) Each agent uses their own number: "que cada agente nos pase su numero". Either the agent or the owner's company can buy it ("ambas funcionan").
- (2026-11-09) A second number kept apart from the personal one: "para que cada agente tenga separado el bot de su numero personal".
- (2026-11-09) Customers must see the agent: "tienen que ver al agente de seguros, no a nuestra empresa".
- (2026-11-09) Coexistence first: "We should prioritize coexistance" (the bot and the agent's WhatsApp Business app share the number).
- (2026-11-12) César: "la idea con cesar es que tenga coexistencia con un nuevo numero que compro".

### Bot
- (2026-11-09) Follows the question and rules spec "Carlos_WhatsApp_Auto_Preguntas_y_Reglas_v2_Condicionados.xlsx" (from the owner).
- (2026-11-09) The bot only answers customers who write first; no templates needed for now.
- (2026-11-09) "construir la app y despues conectar el numero y poder probar todo antes de tenerla corriendo en whatsapp".

### Web portal (CRM)
- (2026-11-09) "Dentro de la plataforma debe haber un CRM. Poco a poco vamos a ir añadiendo cosas."
- (2026-11-05) "a portal web portal ... very simple where he logs in and it works as a crm".
- (2026-11-05) "it should be a web app, not matter window or mac".

### Importing clients from Excel
- (2026-11-05) "ones he logs in he just needs to upload his excel, it should not matter how its organized a tool should detect and organize it for us, so he confirms everything".

### Out of scope
- (2026-11-05) Browser plugin and GNP form filling. Owner: "Se cancela, no hace falta un plugin, solo el portal".

### Rollout
- (2026-11-09) Proof of concept with César first; the company has no website, terms or privacy page yet.
- (2026-11-05) "lets just do it on my computer first, tomorrow we'll adapt".

## How the goal is measured
- Not defined by the owner yet.

## Change log
- 2026-11-05: created from the owner's statements in the first build session.
- 2026-11-05: owner confirmed the north star and map.
- 2026-11-05: owner cancelled the plugin.
- 2026-11-09: owner set the new direction: WhatsApp bot for many agents through a self service portal with a CRM, César first, each agent's own number, customers see the agent, minimal onboarding for non technical users.
- 2026-11-09: owner set coexistence as the priority way to connect numbers.
- 2026-11-11: owner left the "share old chats" choice to each agent; bot resume and repeat-customer rules wait for the teammate's chatbot.
- 2026-11-12: owner set César's number: coexistence on a new number.
