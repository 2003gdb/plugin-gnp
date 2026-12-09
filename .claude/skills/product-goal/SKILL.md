---
name: product-goal
description: plugin-gnp's source of truth for what the app is for and how it should work, written only from the owner's own words. Load at the start of every task in this repo, before planning, coding, reviewing or testing, and update it the moment the owner states how the app should work.
---

# plugin-gnp: product goal

The source of truth for **what** plugin-gnp should be. Code, docs and plans follow it. It never follows them.
From 2026-11-12 to 2026-11-19 this file lived in Erick's repository (`insurance-agent-platform`), where the
portal was `apps/web`. `spec/`, `P-xx` and PR numbers below refer to that repository.

## Rules for using this file
1. Read it before every task; judge plans, changes and tests against it.
2. Ideal ≠ today: the built app may differ. New work aims here; tell the owner about gaps; never edit this file to match code.
3. Only the owner's words change it: date + short quote + section.
4. Never from assumptions, code, docs or other agents. If something seems missing, ask.
5. Conflicts: replace the entry, keep both dates, tell the owner.
6. Product intent only. Technical choices live in the decision log (`docs/portal/README.md`).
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
- (2026-12-02) Temporarily pause the second-factor requirement for the portal: “desactives de moemnto el 2FA”.
- (2026-11-09) Login: ideally Google or a code by email; "por hoy" email and password.
- (2026-11-09) No third party portals for the agent: "ningún portal de 360 Dialog". Steps on Meta's side should stay inside our app where possible ("si se puede en nuestra app mejor, que no entre a business.facebook.com").
- (2026-11-11) Sharing old chats when connecting (Meta's "Share all chats / Don't share chats"): "Agent decides". The portal explains both and recommends neither.
- (2026-11-23) The first setup asks only the person's name and whether they are an agent or a broker, and saves it: "quitar el campo de descripcion quitar la funcionalidad de la pagina web y simplemente pedir el nombre de la persona y pedir si es agente o corredor y guardar eso en db".
- Replaced (2026-11-17): a profile onboarding that built the agent's own web page (description, public email, city, congratulations while "their website is getting built").

### WhatsApp number
- (2026-11-09) Each agent uses their own number: "que cada agente nos pase su numero". Either the agent or the owner's company can buy it ("ambas funcionan").
- (2026-11-09) A second number kept apart from the personal one: "para que cada agente tenga separado el bot de su numero personal".
- (2026-11-09) Customers must see the agent: "tienen que ver al agente de seguros, no a nuestra empresa".
- (2026-11-17) No coexistence: "we don't need their coexistence anymore since it proved to have problems". The number is used only by the bot.
- Replaced (2026-11-09): Coexistence first: "We should prioritize coexistance" (the bot and the agent's WhatsApp Business app share the number).
- Replaced (2026-11-12): César: "la idea con cesar es que tenga coexistencia con un nuevo numero que compro".
- (2026-11-17) Ideally we buy the number: "if we could just buy the number for the agent so that they don't need to buy the number themselves, that would also be easier for them".
- (2026-11-17) Each agent keeps their own Meta business account ("Path B"): "Lets go with PATH B".
- Replaced (2026-11-17, dropped 2026-11-23): the portal makes each agent a public, indexed website on our domain.

### Bot
- (2026-11-12) Follows the conversation spec in `spec/` (draft v3 in markdown). Owner approved the change on 2026-11-12, after Erick's review of PR #49.
- Replaced (2026-11-09): follows "Carlos_WhatsApp_Auto_Preguntas_y_Reglas_v2_Condicionados.xlsx" (from the owner).
- (2026-11-09) The bot only answers customers who write first.
- (2026-11-18) Answering is enough to start, even without Meta's business verification: "sin ella podriamos responder, lo cual es lo unico que necesitamos para empezar".
- (2026-11-12) Approved WhatsApp templates are needed for anything sent outside the 24-hour window (`P-22`). Owner approved the change on 2026-11-12, after Erick's review of PR #49.
- Replaced (2026-11-09): "no templates needed for now".
- (2026-11-09) "construir la app y despues conectar el numero y poder probar todo antes de tenerla corriendo en whatsapp".

### Web portal (CRM)
- (2026-12-08) “Creo que deben de ser dos vistas: Todos y Por atender”, with the same search and filters in both. Todos shows the client list and Por atender shows the follow-up queue.
- (2026-12-03) Switching between client filters should feel immediate: “the experience of clicking around on the app, it's almost immediate”.
- (2026-11-09) "Dentro de la plataforma debe haber un CRM. Poco a poco vamos a ir añadiendo cosas."
- (2026-11-05) "a portal web portal ... very simple where he logs in and it works as a crm".
- (2026-11-05) "it should be a web app, not matter window or mac".
- (2026-12-02) The CRM is for César, not for the bot ("el propósito del CRM es para ver la etapa para César, no para el bot"). Two jobs: "Seguir los prospectos y saber en qué punto están" and "Consultar pagos y cobranza, viendo número de póliza y forma de pago". The experience comes first: fewer fields, merge before adding ("tipo y etapa se pueden juntar en el mismo campo"), no editable field nobody needs ("no hace falta un campo editable"), pages that look good "sin agregar ruido", simple words and no screen text that explains features ("usa palabras simples, no intentes explicar funcionalidades dentro de la UI").
- (2026-11-23) Clients shown as a table, not a list ("en forma de tabla en lugar de forma de lista"), with when we last contacted each client ("cuando fue la ultima vez que lo contactamos"). Messages from the bot count as contact too ("si", asked whether to include them).
- (2026-11-23, later) Design: "very clean", like the reference screenshot (sidebar menu, white panel, quiet table); "move from looking dumb and simple into simple and proffesional", with better fonts following Apple's design guidance (ui-skills.com, emilkowalski/apple-design). Few columns on the main table; the rest "should show as a card when you click on it". Filters go in a bar above the table (owner chose it), the client card opens as a side panel (owner chose it), no metrics row.
- (2026-11-25) Menu corners, with no product name or logo yet: top left shows the agent's own name, plain, not a button ("el puro nombre sin ser boton"); bottom left shows whether the assistant is answering and from which number (owner chose "A"), with the sign out button next to it ("en la parte de abajo agrega el boton para cerrar sesion"). Replaced the same day: the name as a dropdown with email and sign out ("no hace sentido que sea un dropdown").
- (2026-12-02) Remove “Datos para GNP” from Ajustes: “Eso borralo no hace falta”.
- (2026-12-02, follow-up) Remove the retired GNP settings from the database too: “abria que limpiar”.
- (2026-11-26) Ajustes does not show the Facebook help links ("Qué poner en Facebook", "Facebook no aceptó mi número"): "no es necesario que la gente lo vea". The help pages themselves stay.
- (2026-11-25) "Agrega la funcionalidad de pausar al asistente dentro de la vista de detalles de un cliente": a switch at the top of the conversation tab of the client panel pauses the bot for that client. It does not pause by itself when the agent replies.
- Replaced (2026-11-23): "remove the pause asistant on a person", the bot never pauses (owner chose "Nunca pausar"). The conversation is "a second tab on the detail of the person"; the detail is ordered and short in height.
- (2026-11-25) The search finds clients by "nombre, RFC o número de serie del vehículo" (plus phone, plates and policy number, recommended and approved), and the experience must be "super rapida" no matter how many clients. The client panel must not lag when it opens.
- (2026-11-23) "Every thing should have autosave ... every second they change something with the best ux experience possible".
- Replaced (2026-11-23): filters on the left of the table ("donde los filtros esten a la izquierda").
- Replaced (2026-11-23, by 2026-12-02): the clients table has: name; client type ("prospecto / cliente / antiguo cliente"); stage of the process and whether it is quoted or pending a quote; last contact; next planned contact; insurance line with several tags per client ("Autos, Vida, etc."); policy number; start date; coverages or needs. "Tipo de cliente y etapa tienen que ser campos separados: un cliente actual también puede estar en proceso de contratar otra póliza."
- (2026-11-23) Next: a fuller client card when clicking a client, with the file data (coordinated with Erick) and a section for personal and sales notes.
- (2026-12-02) The first goal of the CRM is to know each client, not to gather every quote field: "el primer paso para llegar a la primera meta es hacer un CRM que le ayude a identificar mejor a sus clientes". The platform should look "accesible entendible que no sobresature de campos" and help César "remplazar el excel que usa actualmente para hacer las polizas" (BASE AUTOS 2026.xlsx).
- (2026-12-02) The client card's main tab is the profile ("La pestaña principal tiene que ser el perfil del cliente"): "todo aquello que le puede ayudar a vender mas cotizaciones", meaning business, job, spouse (labeled "Esposa(o)"), number of children and special notes. The notes are one free text box ("un solo texto libre como estaban antes"). No income field ("NO hace falta este campo"). The quote data is another tab: "Mostrar toda la informacion para hacer una cotizacion debe de ser otra pestaña". The WhatsApp conversation tab stays as it is.
- (2026-12-02, later) One WhatsApp tab, named "WhatsApp" ("haz que la pestaña se llame whatsapp"): the bot's current conversation, where César answers. The old portal's chat ("Conversación anterior") and its "Portal anterior" data go away, from the database too: "no hace falta inclusive si esta en la db de alguna manera la quitaria para no dejar codigo y datos muertos". Tabs: Perfil, Cotización, Finanzas, WhatsApp.
- (2026-12-02, later) Also out, from the database too: the first Excel import's copies on the client (serie, placas, póliza, kept twice), the import's "⚠ Revisar" notes on the client ("Borrarlas"), the 4 "Chat de prueba" contacts, and step 4 of a new agent's sign-up, which only said the old test chat was retired.
- (2026-12-02, later) The clients list shows Nombre, Etapa (automatic from the policies for which the person is contratante), Cotización (newest open quote) and Póliza. Etapa is Prospecto, Cliente or Antiguo cliente. The Cotización tab has a separate record with stages Cotizando, Cotizada, Ganada and Perdida. Ganada creates the policy. Decision from the César CRM handoff, confirmed by Carlos (“haz todo”).
- Replaced (2026-12-02, same day): the clients list shows Nombre, Etapa (colored tag) and Póliza. One "Etapa" holds what were type and stage, for César ("Prospecto cliente y antiguo cliente pueden ser parte de etapas que sigue la misma persona"): Prospecto → Cotizando → Cotizado → Cliente → Antiguo cliente. César moves it with one click; Cliente and Antiguo cliente follow the person's policies by themselves (owner chose). The bot's stage is not in the list; what the bot needs from César stays in "Por atender". Póliza: the newest current policy, in amber when it ends within 30 days, with its number and forma de pago. "Próximo contacto" goes: "no hace falta un campo editable", a renewal already shows. To ask César: whether "PENDIENTE" in the Excel's payment status (506 of 527 current policies) means a debt, and whether "O.T. DE CANC." means the policy is cancelled (61 current policies; until he answers they count as cancelled for the stage).
- Replaced (2026-12-02, same day): the stage came only from the bot, next to the type ("no crees que la funcion de \"tipo\" pueda cubrir ese rol mejor?").
- (2026-12-02, later) Every person's name is kept the same way: nombre(s), apellido paterno, apellido materno ("cambiemos la db para que esté igual para todas las personas"). Three boxes in Perfil and Cotización; adding a relative quickly takes one box that splits by itself (owner chose).
- (2026-12-02, later) In Perfil, business, job and family go below the notes ("abajo de las notas en perfil"). Spouse and children are people of the client's group of policies, "para que sea la misma informacion que se llene al mismo tiempo", shown in Perfil so César sees "si tiene esposa que su esposa no tiene poliza con el y entonces pueda vender mas". Each relative has relationship, name, age, phone, gender, whether they drive and whether they are insured elsewhere; age only, no birth date ("mas facil nada mas poner la edad"). Little data for relatives who are not main people or have no policy yet ("tampoco es necesario capturar mucha informacion de las personas si no son principales").
- (2026-12-02, later) Relatives live only in the card, not in the clients table ("No, solo en la ficha"), unless César contacts them on their own phone: then they become main people too ("si es que la esposa tiene telefono y la quiere contactar para una poliza entonces ella tambien se vuelve principal"); if the husband takes out the policies, she stays in the card.
- (2026-12-02, later) Data entry must be "demasiado facil, es decir muy intuitiva y siempre con datos de sugerencia". Owner chose: one-click buttons (+ Esposa(o), + Hijo(a), + Otro); likely relatives already in the portfolio (same phone, address or surname) linked with one click, and a "No" is not suggested again ("no vuelve a salir"); a name box that also finds existing clients; autocomplete of business and job from what César already wrote. Not now: reading relatives from WhatsApp ("D no hace falta").
- (2026-12-02) No notices of what is missing to quote: "Quita las alertas de que hace falta informacion para cotizar, no son necesarias aun".
- (2026-12-02, later) The client card opens a clearer history from an icon in its header: “la quites de ahi y la agregues como en notion arriba como icono de historial”.
- (2026-12-02, later) The history is titled “Historial de cambios”: “llamal historial de cambios”.
- (2026-12-02) Cotización shows only the columns of César's Excel; the other GNP fields wait behind "⋯" (owner chose it). Friendlier, with less data and icons: "todos los botones y palabras saturan si puedes usar iconos seria mejor".
- (2026-12-02) Every field is edited with a click and saves by itself, RFC, serie and placas included ("mejor todo clic y autoguardado"; asked about those three: "Sí, todo igual"). Every change still keeps who, when and the old value.
- Replaced (2026-12-01, by 2026-12-02): the client card has three tabs: Resumen, Más información, Conversación (owner chose "sí"). Resumen is short: the person, their group, a "what is missing to quote" notice and one line per policy. Más información holds everything GNP needs to issue a policy. Total premium shows only in the policy detail ("solo en detalle").
- (2026-12-01) A group is "una persona principal que se encarga de las pólizas" plus the others, whose data is captured too, "son parte de la familia o conjunto". Everyone appears in the clients table; a member shows whose group it is. The owner and admins add a member (an existing client or a new person), remove one, or change the main person, from the card.
- (2026-12-01) A person can have several cars and policies: "una misma persona puede tener varios carros y probablemente varias personas con varias pólizas". A car is stored once and has several policies over time. Policies and cars can be seen, edited and added; nothing is deleted, it is marked (a policy "cancelada", a car "ya no asegurado"). The table shows the newest current policy with "+N". Status comes from the dates, with a "posible cancelación" notice when the Excel has a cancellation note.
- (2026-12-01) RFC, serie and placas are editable, also when incomplete. Saving incomplete data is allowed. Every change keeps who, when and the old value. Owner and admins can edit.
- Replaced (2026-12-01, by 2026-12-02): RFC, serie and placas change behind a confirm window, "como las variables de entorno de Vercel para asegurarnos que hay una buena razón de cambiar el dato", and the card keeps a notice when they are incomplete.
- (2026-12-01) The RFC is stored with homoclave: "Necesitamos que el RFC sea con homoclave".
- (2026-12-01) The data is "para que hagamos una póliza en el portal": the CRM captures every field the GNP portal asks to quote and issue (map in `docs/portal/gnp-policy-fields.md`), including the driver's birth date and gender, person type and vehicle origin (default "Vehículos residentes"), and also César's own GNP choices (business name, payment channel, discounts, special authorization, agent data), "ya que la idea es automatizar toda la operación".
- (2026-12-01) Admins: Carlos enters an agent's account as admin "para poder ver lo que él vería", and from his account makes other existing accounts admins "con un dropdown".
- (2026-12-01) The clients table filters by insurer: "Agrega un filtro para elegir solo a clientes con GNP o solo con Qualitas o si hay algun otro cotizador igual". A client with policies in both shows under each.

### Finanzas
- (2026-12-02) Customer payments are recorded by receipt. When asked how César should record installment payments for a policy, the owner answered "por recibo".
- (2026-12-02) For imported receipts with missing amounts or due dates, the owner chose "Capturar datos reales". Keep the imported status until César fills in the receipt data needed to calculate the balance or overdue status.
- (2026-12-02) For insurer commission deposits, the owner chose "Abonos por póliza". Each deposit has an amount and date. The policy shows the commission collected and the remaining balance.
- (2026-12-02) The owner accepted an optional expected commission payment date ("usemos tu recomendacion"). Use it to place the outstanding commission in the forecast month. If the date is missing, the commission stays visible as outstanding without a forecast month.
- (2026-12-02) Intermediated premiums sum the total premium of policies whose coverage starts in the selected period. For a January filter, the owner chose "Pólizas que iniciaron vigencia en enero".
- (2026-12-02) Upcoming renewals show "Pólizas que vencen en los próximos 30 días", excluding canceled policies and policies with a registered renewal, as specified in the selected option.
- (2026-12-02) A commission already marked paid in the Excel stays "Cobrada, sin fecha" until César records the actual deposit. Only dated deposits count toward a month.

### Importing clients from Excel
- (2026-11-05) "ones he logs in he just needs to upload his excel, it should not matter how its organized a tool should detect and organize it for us, so he confirms everything".
- (2026-12-01) Nothing from the Excel is left out: "no omitamos el dato, dado que cesar lo tiene por algo". Doubtful rows are imported with a "⚠ revisar" note, not held back. Every column becomes a field; rarely used ones go under "Más datos". People named in a row (driver, insured) are added: "si tienen un nombre hay que agregarlos".
- (2026-12-01) Clients without a phone still appear in the list (owner chose making the WhatsApp id optional).

### Out of scope
- (2026-11-05) Browser plugin. Owner: "Se cancela, no hace falta un plugin, solo el portal".
- Replaced (2026-12-01): GNP form filling was out of scope (2026-11-05). Now the goal is to automate the work César does by hand in the GNP portal: "a futuro necesitamos los datos para los consigamos y poder automatizar el proceso que haria cesar manualmente en el portal de GNP".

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
- 2026-11-12: owner approved two replacements from Erick's review of PR #49: the spec source is `spec/` (v3 markdown), and templates are needed outside the 24-hour window.
- 2026-11-17: owner dropped coexistence for a number used only by the bot, chose each agent's own Meta account with a web page the portal creates on our domain, and described the profile onboarding (description, public email, city). The "share old chats" entry of 2026-11-11 only applied to coexistence.
- 2026-11-18: owner said that answering customers is enough to start, without business verification.
- 2026-11-23: owner asked for the clients CRM as a table with filters on the left and the last contact date.
- 2026-11-23: owner asked for a clean, professional redesign (sidebar, few columns, side panel with Datos and Conversación tabs, Apple-style type), no bot pause, and autosave everywhere.
- 2026-11-23: owner dropped the agent web page and the description; setup asks name and agent or broker. Owner listed the CRM table fields (client type apart from stage) and the fuller client card as next.
- 2026-12-01: owner set the Excel import rules (nothing left out), groups with a main person, several cars and policies per person, guarded edits of RFC, serie and placas, RFC with homoclave, the three-tab client card, admins, and capturing every GNP field to automate César's GNP work later (replaces "GNP form filling" as out of scope).
- 2026-12-01: owner asked for an insurer filter on the clients table (GNP, Quálitas or any other).
- 2026-12-02: owner made the client profile the card's main tab (business, job, spouse, children, notes), moved the quote data to a "Cotización" tab with only the Excel's columns and icons, removed the "missing to quote" notices and the confirm window (every field clicks and autosaves). Replaces the three-tab card and the guarded RFC, serie and placas edits of 2026-12-01.
- 2026-12-02 (later): owner moved business and job below the notes and replaced the free-text spouse and children count with a Familia list of the group's people (relationship, age, phone, gender, drives, other insurance), only in the card unless César contacts them, with one-click buttons, likely-relative suggestions and autocomplete.
- 2026-12-02 (later): owner set the CRM's two jobs and its focus on César's experience, merged type and stage into one Etapa (Cliente and Antiguo cliente automatic), dropped Próximo contacto and asked for every name in three parts.
