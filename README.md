# plugin-gnp

Two pieces that work together so an insurance agent can quote and issue GNP auto policies with a few clicks.

1. **CRM (`web/`)**: a small Next.js web app. The agent logs in, uploads his Excel (any layout), confirms what the system detected, and gets a clean client list.
2. **Browser extension (`extension/`)**: a Chromium extension (Chrome, Edge, Brave). On the GNP intermediary portal he opens the side panel, picks a client and vehicle, and presses **Llenar esta página**. It fills every field it recognises and marks them green (filled), yellow (check) or red (could not fill). **It never presses Siguiente, Cotizar, Emitir or Pagar.** He does that.

The product goal (what the app must do, in the owner's words) lives in `.claude/skills/product-goal/SKILL.md`. Technical decisions are in `docs/DECISIONS.md`.

## Run it on your computer

Needs Node.js 22.5 or newer (uses Node's built-in SQLite).

```bash
cd web
npm install
npm run dev
```

Open http://localhost:3000. The first visit asks you to create the agent's account.

## Install the extension

1. Open `chrome://extensions` (Edge: `edge://extensions`).
2. Turn on **Developer mode**.
3. Click **Load unpacked** and choose the `extension` folder of this repo.
4. Pin the "Asistente GNP" icon.
5. In the CRM go to **Extensión GNP**, click **Generar clave**, then open the extension and paste the CRM address (`http://localhost:3000`) and the key.

## Try it without GNP

Open http://localhost:3000/simulador/index.html. It is a practice cotizador built the same way as the GNP portal (Angular Material dropdowns that load one after another, input names with timestamps). It has no GNP branding and sends nothing. Pick a client in the extension and press **Llenar esta página** on each step.

## First run on the real GNP portal

I could not see the real cotizador because it sits behind the login, so field labels are matched by meaning ("Código postal", "Marca", "Submarca", "Modelo" and so on). On the first real quote:

1. Log in to GNP yourself (the login has reCAPTCHA, the extension does not touch it).
2. Open the auto cotizador, open the extension, pick a client, press **Llenar esta página**.
3. For any field that stays empty, open **Enseñar un campo que no se llena**, press **Asignar** and click the field. The extension remembers it from then on.
4. Open **Diagnóstico** and press **Descargar estructura de la página** on each step. The file has the field names and options only, no client data. Send those files to the developer so the matching can be tuned for everyone.

Taught fields can be exported and imported (to copy them to the agent's computer).

## Excel import

- Accepts `.xlsx`, `.xlsm` and `.csv` (UTF-8 or Windows encoding, comma or semicolon). Old `.xls` files must be saved as `.xlsx` first.
- Finds the header row even under titles, skips totals and notes, reads sheets with no headers, and turns vertical "ficha" sheets around.
- Recognises columns by their header and by their content (RFC, CURP, email, 10 digit phones, postal codes, VINs, brands, years).
- Splits combined columns: full name (uses the RFC or CURP to tell "Juan Pérez López" from "Pérez López Juan"), "Nissan Versa Advance 2020", one-line addresses.
- Fills gaps: birth date and sex from the CURP, birth date from the RFC, the leading zero of CDMX postal codes.
- Rows of the same person become one client with several vehicles. Re-importing updates existing clients instead of duplicating them.
- Optional: set `ANTHROPIC_API_KEY` in `web/.env` to show a **Revisar con IA** button. It sends only the column headers and 3 example values per column to Claude.

## Where the data lives

- CRM data: `web/data/crm.db` (SQLite). Back up that file.
- Extension: the CRM address, key and taught fields stay in the browser. The selected client is kept in session storage and is cleared when the browser closes.

## Tests

With the CRM running on port 3000 and an empty database (`rm -rf web/data`):

```bash
cd web
npm run test:detect
npm run test:e2e
```

`test:detect` prints what the import detects in each file in `samples/`. `test:e2e` loads the extension in Chromium, imports the samples, and fills the simulator step by step (including auto mode, teach mode, and a check that it never presses Emitir).

## Known limits

- Real GNP labels are not verified yet (see "First run" above).
- Models whose name is a single character, like Mazda "3", may need picking by hand.
- Opera does not support the side panel API. Chrome, Edge and Brave do.
- To put the CRM online later, SQLite needs a server with a disk (a small VPS, Railway, Fly.io). On Vercel it would need a hosted database instead.
