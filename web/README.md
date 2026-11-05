# CRM (web)

Next.js app: login, Excel import, clients and vehicles, and the API the browser extension uses.

See the main [README](../README.md) for setup. Useful scripts:

- `npm run dev` starts the CRM on http://localhost:3000
- `npm run samples` regenerates the example spreadsheets in `../samples`
- `npm run test:detect` shows what the import detects in each sample
- `npm run test:e2e` runs the full flow with the extension in Chromium (CRM must be running with an empty database)
