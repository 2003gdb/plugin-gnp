# La Latino Seguros (OVL) — portal map for importer

> **Estado (2026-12-13):** todo sale vacío. Según el dueño, el agente apenas empieza con Latino y probablemente aún no tiene clientes. No hay parser hasta tener un archivo real.

Date: 2026-12-13. Session: the agent's own user (agent key shown in Innova header and passed as `qprom` / `u` / `valor` in URLs; promotor key also present).
Mode: read-only. No settings changed, no forms saved.

**Bottom line: no file was downloaded.** Every report/search that should list this agent's business came back empty ("No se encontraron datos para exportar", "No existe Información", "No se encontraron registros", "No records to display"). The cobranza portal opens with an empty menu. So we could not see column headers, identifier formats, or status values from real files.

---

## 1) Executive summary

| File | Screen path | Format | Ramos | CRM use | Time window | Result |
|---|---|---|---|---|---|---|
| Sábana Emitido (Autos / Personas / Diversos) | Indicadores y Reportes > Sábanas/Detalle > Emitido | "Descargar Excel" (format not seen) | Autos, Personas, Diversos | Portfolio / issued policies | Year + month checkboxes, years 2021–2026 | No data, all 3 ramos, years 2021–2026 |
| Sábana Pagado (Daños / Personas) | same page > Pagado | Excel (not seen) | Daños, Personas | Paid receipts | same | No data (both, 2021–2026) |
| Sábana Siniestros (Daños / Personas) | same page > Siniestros | Excel (not seen) | Daños, Personas | Claims | same | Options seen; not run |
| Detalle Productos | Indicadores y Reportes > Producto | on-screen table + Descargar Excel | all (by Ramo Comercial) | Totals only | Year/month | "No existe Información" (2021) |
| Detalle Promotor-Agente | Indicadores y Reportes > Agente / Promotor | on-screen table + Descargar Excel | all | Totals only | Year/month | Empty table at load |
| Previo de Renovación | Innova > Mis Solicitudes > Previo Renovación | on-screen grid | not stated | Renewals | Fecha Desde/Hasta (DD/MM/YYYY) | 0 records for 01/01/2020–31/12/2027 |
| Cobranza General (recibos al cobro) | Cobranza > Recibos al cobro / Pago en línea / Cobranza General | ? | ? | Pending receipts | ? | Portal opens but "MENÚ PRINCIPAL" has no items |

---

## 2) Navigation tree

```
OVL (solicitud.latinoseguros.com.mx:8089/ovl/)  — Joomla site
├── Pago en línea  → /pagolinea/ (SPA)            [DESCARTADO] one policy at a time; pay/direct-debit flow
├── Inicio
├── Productos
│   ├── Movilidad / Médica Latino 360 / Aula / Vida / Empresa / Hogar / Protege
│   │       → quoters (Cotizador), support material, Endosos (autos)   [DESCARTADO] no reports
├── Cobranza
│   ├── Recibos al cobro / Pago en línea / Cobranza General
│   │       → iframe /ovl/complementos/cobranza_general.php
│   │       → takes over the whole tab: solicitud.latinoseguros.com.mx/portalcobranza/Startup/Inicio.aspx
│   │       ("Cobranza Latino" v1.1). Sidebar "MENÚ PRINCIPAL" is EMPTY   [NO ACCESIBLE]
│   ├── Facturación Electrónica → /portalfacturacion/ (menu "PROMOTOR")
│   │       └── Consulta facturas actuales → server error page        [DESCARTADO] commission invoices
│   ├── Actualización de cliente → /ClienteUnico/ClienteUnico/ConsultaCliente.aspx
│   │       ("Cliente Único"; needs name/RFC/Id; has edit icons)        [DESCARTADO] one client at a time
│   └── Convenios → /portalCobranza/Startup/Generales.aspx  "Acceso Domiciliados: No tiene permiso"  [NO ACCESIBLE]
├── Mi Oficina
│   ├── CFDI video/manual, Editar Perfil (not opened), SASP, Manuales (PDF/video)
│   ├── Agente tab: PDFs (Plan anual incentivos, "Comisiones Agente" = static PDF, requisitos, directorio…)
│   ├── Consulta de documentos → /Impresion/ControlImpresion/Promotor.aspx (SERIP)
│   │       grid: ACC, S.A., PÓLIZA, C/I, ASEGURADO, N.CLIENTE, TIPO DOC, END., AGEN., PROM., RAMO, CAT., FIL., REM., ESTATUS, F.EMISION, F.MO…
│   │       empty search (Estatus=Publicación) → "No records to display"   [OPCIONAL] print/doc control, not portfolio
│   ├── Siniestros por ramo → spinner never finished (>10 s)           [NO VERIFICADO]
│   ├── Consulta de siniestros reportes autos (not opened)
│   └── Solicitud de papelería (not opened)
├── Innova → solicitud.latinoseguros.com.mx/Innova/  (opens on "Nueva Solicitud" form — not touched)
│   ├── Mis Solicitudes
│   │   ├── Nueva Solicitud                                             [DESCARTADO] write form
│   │   ├── Consulta de Solicitudes  (Folio, Estatus, Póliza, Fechas, Cliente) → 0 results 2020–2027  [DESCARTADO] workflow tickets
│   │   ├── Registro de Reembolso                                       [DESCARTADO] write
│   │   └── Previo Renovación (Folio, Póliza, Fecha Desde/Hasta) → 0 results   [OPCIONAL] renewals; empty
│   ├── Conexion Latino > CONECTAR AGENTE (not opened)
│   └── Facturación > Consulta facturación = "Consulta EECC Agentes / Promotores"
│           (Año, Mes, Procesar; also a "Guardar" invoicing-settings block)  [COMISIONES – solo existencia] not run
├── Indicadores y Reportes  (iframe app: reportes.dc44tau8meuzc.amplifyapp.com)
│   ├── Sábanas/Detalle      [USAR si hay datos]  ← only real bulk export found
│   ├── Producto             [OPCIONAL] totals
│   └── Agente / Promotor    [OPCIONAL] totals
└── Comunicados
```

---

## 3) Per-file detail (what was verified)

### Sábanas/Detalle (the only bulk export)
- Filters (left): **Fecha** (years 2021, 2022, 2023, 2024, 2025, 2026; checking a year auto-checks its 12 months, months can be unchecked one by one), **Inicial-Renovación** (Nuevo, Renovación, Total), **Producto** (long list, e.g. Asistencia Médica Colectivo/Individual, Calidad de la Vivienda, Camiones, Colectivo, Colectivo UMAS, Diversos, Escolar, Flotilla, Fortaleza, Grupo, Grupo Deudores, Incendio, Individual, …), **Estado** (the 32 Mexican states).
- Report type (right, one radio at a time): **Emitido** → Autos / Personas / Diversos; **Pagado** → Daños / Personas; **Siniestros** → Daños / Personas.
- At least one month is required ("Debe seleccionar al menos una fecha para realizar la descarga.").
- Oldest year offered: 2021. So the history window is about 6 years (inferred from the list; not tested past that).
- Multi-year selection was accepted: no error about too wide a range. 2021–2026 was sent with no error other than "No se encontraron datos para exportar".
- Tested: Emitido Autos/Personas/Diversos for 2026, and for 2021–2026 (Diversos, Autos); Pagado Daños/Personas for 2021–2026. All returned no data. Siniestros not run.
- Columns, file format, encoding: **unknown**, because no file was produced.

### Producto / Agente-Promotor (indicator tables)
- Producto table columns: Ramo Comercial, # Pólizas, Pma Emitida, Prima Devengada, Siniestralidad, % Sin, Pma Pagada, Pma Asistencia, Pma Ne… Cancela… (cut off at the right edge).
- Agente/Promotor table columns: Promotor, # Pólizas, Pma Emitida, Prima Devengada, Siniestralidad, % Sin, Pma Pagada, Pma Pag Asis Total, Pr… Ca… (cut off).
- Totals only, not one row per policy. Not useful for receipt-level import.

### Previo de Renovación (Innova)
- Filters: Folio, Póliza, Fecha Desde, Fecha Hasta (date picker, **DD/MM/YYYY**). Results per page: 20 by default.
- A search needs at least one filter. 01/01/2020–31/12/2027 returned "No se encontraron registros".
- No export button seen (the grid was empty, so a button may only show up with results — not verified).

---

## 4) Discarded / not accessible

| Module | Reason |
|---|---|
| Cobranza General (portalcobranza) | Opens, but the menu is empty. Looks like this user has no cobranza permission (inferred). |
| Convenios (domiciliados) | "No tiene permiso". |
| Pago en línea | One policy at a time; payment flow. |
| Cliente Único | One client at a time; edit actions present. |
| Facturación Electrónica / EECC | Commission invoicing (commissions only noted). Facturación consulta page threw a server error. |
| Innova Nueva Solicitud / Reembolso | Forms that write data. |
| Consulta de Solicitudes | Workflow tickets (100+ workflow statuses), not policies. |
| SERIP Consulta de documentos | Print-control registry; empty. |
| Productos pages | Quoters and material only. |

---

## 5) Data gaps and mitigation

- **No data visible for this agent key anywhere.** Either (a) the agent has no Latino business yet, or (b) the reports are scoped to another key (promotor / other agent code). Not proven either way.
- **Receipts (pending / paid / cancelled / rejected charges):** the only place for these is the Cobranza portal, and its menu is empty for this user. Pagado sábana covers paid receipts (column set unknown). We found no source for pending, cancelled, or rejected receipts.
- **Phones / email / RFC / VIN / plates:** unknown, because no file. Innova and Cliente Único forms have RFC, Teléfono and E-mail fields, but only one record at a time.
- **History window:** Sábanas offers 2021–2026.
- Fix: ask the agent or the Latino commercial executive (the page shows an Ejecutivo Comercial contact) (1) to turn on the Cobranza portal menu for this user, and (2) to confirm the agent has policies under this key. Then re-run Sábanas Emitido + Pagado for 2021–2026 and the Cobranza export.

---

## 6) Open questions

1. Does this agent key have any Latino policies in force? If so, under which key?
2. Can Latino give the Cobranza portal (recibos pendientes / cancelados / rechazos) to this user? What does it export?
3. Sábanas export: what format (xlsx/csv), which columns, does it include the receipt number, the policy number, and contact data?
4. Previo de Renovación: does it show the old→new policy link and an export once there is data?
5. "Siniestros por ramo" never finished loading. Retry later.
6. Not verified and not opened: a file `~/Downloads/Lista_previos_renovacion.xlsx` (Dec 8) was already there before this session. Its name matches Innova's "Previo Renovación", but it may come from another insurer. Ask the user before using it.
