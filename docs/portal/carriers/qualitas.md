# Quálitas agent portal map (Portal Agentes 360)

Explored 2026-12-13, read-only, on `https://www.qualitas.com.mx/group/guest/...` (agent session, 1 agent key).
Archivos reales: no se guardan en el repo (tienen datos de clientes).
Everything below is verified unless marked *(inferred)*.

Pago de comisión: Quálitas paga **cada 10 días**, una vez por decena (1–10, 11–20, 21–fin de mes), con un estado de cuenta por decena (owner, 2026-12-14). Finanzas la cuenta en el mes en que pagó el cliente.

## 1. Executive summary

| File (as downloaded) | Screen path | Format | CRM use | Time window (verified) |
|---|---|---|---|---|
| `cobranza.xls` | Administración › Pólizas por cobrar (also Inicio › "Pólizas por cobrar") | XLS (BIFF8) or PDF | Pending receipts (due + overdue in grace) | No filter. Fixed: today → ~+1 month ("HASTA EL <date>" in preamble); also lists already-overdue receipts |
| `poliza-emitida.xls` | Reportes › Pólizas emitidas | XLS / PDF | Portfolio backbone: every policy + endorsement issued | Date range; min = 1st day of same month last year (01/12/2025 today). 13-month range accepted in one call |
| `pagada.xls` | Reportes › Pólizas pagadas | XLS / PDF | Paid receipts | Same as emitidas (13 months accepted) |
| `poliza-cancelada.xls` | Reportes › Pólizas canceladas | XLS / PDF | Cancelled policies + cause | Same as emitidas (13 months accepted) |
| `poliza-vencida.xls` | Reportes › Pólizas por vencer | XLS / PDF | Upcoming renewals, has vehicle + model year + client code + address | Min = 1st of current month; max ≈ end of month +2; ≤ 90 days per query *(90-day rule verified on renovadas; por vencer accepted 01/12→28/02 = 89 d)* |
| `polizasRenovadas.xls` | Reportes › Pólizas renovadas | XLS / PDF | Renewal link old → new policy | Min = today − 3 months; max = today + 2 months; **max 90 days per query** (error "La búsqueda es mayor a 90 días") |
| `no-renovadas.xls` | Reportes › Pólizas no renovadas | XLS / PDF | Lost renewals + reason | Same as renovadas |
| `siniestro.xls` | Reportes › Pólizas siniestradas | XLS / PDF | Claims (optional) | Same as emitidas |

Full history: **no**. The longest window is ~13 months back (emitidas/pagadas/canceladas/siniestros). Year picker greys out 2019-2024; month picker in 2025 only enables Dec.
Good news *(verified by cross-check)*: since auto policies are annual, `emitidas` (13 months) contained 24/24 policies of `cobranza`, 15/15 of `por vencer`, 80/85 of `pagadas`, 30/32 of `canceladas`. So one 13-month `emitidas` pull ≈ the active portfolio.
No rejected-bank-charge (rechazos) report exists in the menu.

## 2. Navigation tree

```
Inicio (dashboard: counters "Pólizas por cobrar / canceladas / por emitir", monthly summary Pagadas/Emitidas/Siniestro/Canceladas — links to the reports below with ?month=N)
├─ Cotizaciones › Nueva / Lista de cotizaciones / Cotizaciones turistas ........ [DESCARTADO] quotes
├─ Inspección vehicular › Carga de fotografías / Enlace / Solicitudes / Renovación otra compañía ... [DESCARTADO]
├─ Consulta de pólizas (search by póliza, serie, RFC, nombre, placas) ............ [NO EXPORTABLE] 1 policy at a time; richest detail
├─ Programa de lealtad ........................................................... [DESCARTADO]
├─ Administración
│  ├─ Pólizas por renovar (date range, table only, action buttons Renovar/No renovar) [NO EXPORTABLE] use "Pólizas por vencer"
│  ├─ Pólizas por cobrar ........................................................ [USAR]
│  ├─ Calendario (dropdown "Reporte": Emitidas, Cobranza, Siniestros, Canceladas, Pagadas, Vencimiento; pdf/xls) [OPCIONAL] per-month version of the same reports (not downloaded; inferred same layouts)
│  └─ Renovaciones QR ........................................................... [NO ACCESS] "No tiene los permisos…"
├─ Reportes
│  ├─ Pólizas emitidas .......................................................... [USAR]
│  ├─ Pólizas emitidas turista .................................................. [DESCARTADO] tourist (not explored)
│  ├─ Pólizas renovadas ......................................................... [USAR]
│  ├─ Pólizas no renovadas ...................................................... [USAR]
│  ├─ Pólizas pagadas ........................................................... [USAR]
│  ├─ Pólizas canceladas ........................................................ [USAR]
│  ├─ Pólizas canceladas turista ................................................ [DESCARTADO]
│  ├─ Pólizas siniestradas ...................................................... [OPCIONAL]
│  ├─ Pólizas siniestradas turista .............................................. [DESCARTADO]
│  ├─ Pólizas por vencer ........................................................ [USAR]
│  ├─ QSeguimiento .............................................................. [NO ACCESS]
│  └─ QIndemnización (external indemnizacion.qualitas.com.mx) ................... [DESCARTADO] not opened
├─ Ingresos y gráficas
│  ├─ Comisiones y bonos (per-decena statements, PDF + Excel each; "Adjuntar XML" button not touched) [OPCIONAL] commissions exist
│  ├─ Constancia de retención ................................................... [DESCARTADO] not opened
│  ├─ Producción acumulada (monthly totals, xls/pdf "Descargar Resumen") ......... [DESCARTADO] aggregates only
│  └─ Índice de cancelación (chart by year) ..................................... [DESCARTADO] aggregates only
├─ Aquí contigo › materials/training .......................................... [DESCARTADO]
├─ Clientes y prospectos
│  ├─ Listado de clientes (search only; cols Nombre, Creado por, Tipo, RFC, CP; Editar/Eliminar) [NO EXPORTABLE]
│  └─ Agregar cliente ........................................................... [DESCARTADO] write
├─ Consulta de flotas (0 fleets for this agent) ................................. [DESCARTADO]
├─ Capacitación / Condiciones y Avisos / Qualiguía / RC Agentes / CFDI 4.0 / Soy Agente Q / Cotizador Digital [DESCARTADO]
└─ User menu: Información de la cuenta / Cambiar contraseña / Información personal / Administrar cuentas / Cerrar sesión [DESCARTADO]
```

### How to pull each report (date-range screens)
All date screens share one picker: field "Mes o fecha a consultar" → click start, pick day; click end, pick day → **Buscar** → table + "Selecciona el formato de descarga" (PDF icon, XLS icon). Click month title to jump month/year. Typing dates was not tried.
Table pages show 25/50/200 rows, but the XLS export contains **all rows** (cobranza: web 2 pages, file 31 rows).

## 3. Per-file columns and parsing traps

### Shared layout (all 8 files)
- Real BIFF8 `.xls` (OLE2 "Composite Document", template from 2011), needs `xlrd` (or calamine). Not HTML-disguised.
- 3 sheets (`<report name>`, `Hoja2`, `Hoja3` empty); `renovadas` has 1 sheet.
- **Preamble rows 0-12**: Quálitas logo text, address, agent block (OFICINA, NUM. AGENTE, AGENTE, CALLE, COLONIA, CP; ESTADO, TELÉFONO, RFC, CÉDULA = agent's own data), report title, period text ("DEL 01 DE DICIEMBRE DEL 2025 / AL 31 DE …").
- **Header at row 13** (+ row 14 second header line in some), data from row 16/17. Then blank rows and a **footer**: `FECHA DE GENERACIÓN: DD/MM/YYYY`, `DISTRIBUIDO VÍA INTERNET`, totals (`PRIMA TOTAL:`, `PRIMA NETA:`, `TOTAL DE IMPORTE:`). Stop at first blank row.
- **Merged-cell layout**: columns are sparse (every 2nd col), and **header cell column ≠ data column** for some fields (header 1 col right of data). Map by data position, not header position.
- All cells are text (`dtype=str`); numbers like `0000…` keep leading zeros.
- Dates in data: `YYYY-MM-DD`. Generation date in footer: `DD/MM/YYYY`.
- Money: no symbol in cells, thousands comma, 2 decimals (`9,999.99`); cancellations negative with leading `-`.
- Encoding: some name cells contain U+FFFD `�` where Ñ/Í/Á was (source already broken, e.g. `MAR�A`); happens in cobranza, emitidas, pagadas, canceladas, por vencer, siniestros. Renovadas/no-renovadas decode fine. Match on policy number, not name.
- Ramo always `04` (autos). Moneda `00`/`MXN`/`$`/`PESOS` depending on file.

### Identifier formats
- Póliza: 10 digits (`<poliza>` = `9999999999`).
- Endoso: 6 digits, `000000` = base policy; others are endorsements.
- Full key in some files: **18 digits** = ramo(2) + póliza(10) + endoso(6), e.g. `04<poliza>000000` (por vencer, no renovadas).
- Recibo (Número de recibo / CTRL. NUM / NUMERO RECIBO): 10 digits with leading 0.
- Serie (receipt sequence): `NN/NN` = receipt n of total (`01/01` annual, `03/12` monthly, `01/04` quarterly).
- No. asegurado / Código (client id): 10 digits with leading 0. Present in cobranza and por vencer → usable client key.
- Inciso: 4 digits `0001` (siniestros, consulta).
- Siniestro 7 digits, Reporte 7 digits.

### 3.1 Pólizas por cobrar — `cobranza.xls` (sheet "Cobranza Pendiente") [USAR]
Title "COBRANZA PENDIENTE", "HASTA EL YYYY-MM-DD". Header row 13 (data col → header text):
`1 RAMO | 3 No. PÓLIZA | 5 ENDOSO | 8 CTRL. NUM | 10 SERIE | 12 FIN.VIGENCIA | 14 VENCIMIENTO | 16 PAGO | 19 No. ASEGURADO (header at 20) | 23 ASEGURADO | 26 TELÉFONO | 29 MONEDA | 30 IMPORTE (header at 32)`
- 31 rows (1 per pending receipt; same policy can repeat for consecutive receipts).
- Trap: header names lie. Compared to the web table: `FIN.VIGENCIA` = receipt due date ("Fecha de vencimiento"), `VENCIMIENTO` = due date + grace ("Fecha de vencimiento + Periodo de gracia"), `CTRL. NUM` = Número de recibo.
- **TELÉFONO column is empty in all rows.**
- PAGO values: `M` (mensual), `T` (trimestral *(inferred)*). Other codes seen elsewhere: `C` contado.
- Includes receipts already past grace (oldest seen ~25 days overdue).
- Footer `TOTAL DE IMPORTE:`.
- Web table has extra "Pagar en línea" (not in file). No date filter.

### 3.2 Pólizas emitidas — `poliza-emitida.xls` (sheet "Poliza Emitida") [USAR]
**Importada en el portal** (`issued_policies`, reporte `qualitas_emitidas`): cada fila es una observación; las filas base crean la póliza o llenan sus campos vacíos; una póliza que solo trae endosos se crea con nombre, número y ramo; los endosos nunca cambian una póliza existente. No va a "Por atender".
Header row 15: `1 Moneda | 3 Nombre Asegurado | 7 Ramo | 9 Póliza | 11 Endoso | 13 Fecha Emision | 15 Vigencia Desde | 17 Prima Total | 19 Tipo Operación | 21 Usuario`
- 129 rows for 13 months, 117 distinct policies.
- Tipo Operación values: `Poliza` (endoso 000000), `Sin Prima`, `Rehabilitacion`, `Incremento de Recargos` (all with endoso ≠ 0).
- Usuario: `MAESTRA`, `OTRO MEDIO`.
- Moneda `00`. Prima `0.00` on Sin Prima rows.
- Trap: preamble title says "MES DE <first month>" even for multi-month range.
- No vigencia-hasta, no vehicle, no phone. Fin de vigencia = desde + 1 year *(inferred)*.

### 3.3 Pólizas pagadas — `pagada.xls` (sheet "Pólizas Pagadas") [USAR]
Two-line header rows 13-14: `3 RAMO | 5 PÓLIZA | 7 ENDOSO ORIGINAL | 9 NUMERO RECIBO | 11 MONEDA | 13 F.PAGO | 15 SERIE | 17 PRIMA NETA | 19 PRIMA TOTAL | 21 ASEGURADO (header at 22)`
- 268 rows / 266 distinct recibos: **exact duplicate rows exist** (2) → dedupe by recibo.
- F.PAGO = payment date `YYYY-MM-DD` (not payment method). Moneda `MXN`.
- **No payment channel / forma de pago** column.
- Footer `PRIMA TOTAL:` / `PRIMA NETA:`.

### 3.4 Pólizas canceladas — `poliza-cancelada.xls` (sheet "Póliza Cancelada") [USAR]
Two-line header 13-14: `1 DÍA | 3 RAMO | 5 PÓLIZA | 7 ENDOSO ORIGINAL | 9 ENDOSO MODIF. | 11 MONEDA | 13 F. EMISIÓN | 15 FORMA PAGO | 17 PRIMA NETA | 19 PRIMA TOTAL | 21 ASEGURADO (hdr 22) | 25 CAUSA | 26 OBSERVACIONES (hdr 27)`
- 32 rows, 1 per policy.
- Trap: `F. EMISIÓN` is the **cancellation date** (web label "Fecha de cancelación"); `DÍA` = its day. `ENDOSO ORIGINAL` = the cancellation endorsement number (≠ 000000); `ENDOSO MODIF.` always `000000`.
- Moneda `$`. Primas negative (`-9,999.99`).
- FORMA PAGO: `C`, `M`, `T`.
- CAUSA → OBSERVACIONES (truncated to 35 chars):
  - `CANC.AFP` → CANCELACION AUTOMATICA POR FALTA DE PAGO.
  - `CXFP.INI` → CANCELACION TOTAL POR FALTA DE PAGO
  - `C.TXSUST` → CANCELACION TOTAL POR SUSTITUCION D(e póliza)
  - `CSA` → CANCELACION A SOLICITUD DEL ASEGURA(do)

### 3.5 Pólizas por vencer — `poliza-vencida.xls` (sheet "Vencimiento de Poliza") [USAR]
Three-line header 13-15. **Each record = 2 rows** (+1 blank):
- Row A: `1 Vence (YYYY-MM-DD) | 3 Número (18-digit ramo+póliza+endoso) | 5 F.Pag | 7 Código (No. asegurado) | 11 Nombre | 15 Clave (vehicle key, 5 digits) | 17 Descripción (vehicle) | 19 Num/Stro (claims count 0/1)`
- Row B: `7 Domicilio - Teléfono (address text) | 15 Cober (01..04) | 17 Modelo (year YYYY)`
- 15 records. Footer legends: `COBERTURAS 01 AMPLIA 02 PLUS 03 LIMITADA 04 PREMIUM`, `FORMAS DE PAGO A ANUAL S SEMESTRAL…` (truncated), `TOTAL DE OPERACIONES: 5` (does not match 15 records — ignore).
- F.Pag values: `M`, `C`.
- "Domicilio - Teléfono" holds **address only, no phone digits** in all 15 rows.
- Only file with **model year** and claims count.

### 3.6 Pólizas renovadas — `polizasRenovadas.xls` (sheet "Pólizas Renovadas") [USAR]
Two-line header 13-14: `3 PÓLIZA ANTERIOR | 5 FECHA VENCIMIENTO | 7 AUTOMOVIL MODELO | 9 NOMBRE ASEGURADO | 11 PLAN | 13 PAGO | 15 PÓLIZA RENOVADA`
- 6 rows (web showed same). **Renewal link: old póliza → new póliza** (both 10 digits, new number unrelated to old).
- PLAN: `AMPLIA`. PAGO: `CONTADO`, `MENSUAL` (words, not letters).
- Trap: vehicle text cut at 50 chars and **model year dropped** (web shows it).

### 3.7 Pólizas no renovadas — `no-renovadas.xls` [USAR]
Two-line header: `3 POLIZA (18-digit) | 5 PRIMA TOTAL | 7 NOMBRE ASEGURADO | 9 NUMERO SERIE (VIN) | 11 F.VENCIMIENTO | 13 MOTIVO | 15 COMPETENCIA`
- 1 row in sample; serie/motivo/competencia empty in it. Motivo values not observed.

### 3.8 Pólizas siniestradas — `siniestro.xls` (sheet "Apertura de Siniestros") [OPCIONAL]
Three-line header; each claim = 3 rows: (Día, Ej, Ramo, Siniestro, Reporte, Póliza, Endoso, Inciso, F.Emisión, I.Vigencia, F.Ocurrido, H.Reporte, Causa code, "Modelo y Des. Vehículo") / (CME, CM, Estimación, Coberturas afectadas code, Detalle text, "Nombre y Tel. Asegurado" = name cut at 15 chars, no phone) / (Ubicación). Footer "Número de Siniestros N". 19 claims.

## 4. Discarded modules
- Pólizas por renovar: no export; has write actions (Renovar Pólizas, Causa de no renovación). Same data (plus Descuento cartera, prima actual/anterior) not in any file.
- Consulta de pólizas: per-policy only. Shows RFC, No. asegurado, "Teléfono celular del asegurado" (empty in the one checked), address, VIN, motor, placas, póliza anterior/renovada, coberturas, receipt list with Estado (`PAGADO` / "Pagar en línea"). Has "Cancelar póliza" control — avoid.
- Listado de clientes: search only, no export; Editar/Eliminar.
- Producción acumulada / Índice de cancelación: aggregates.
- Comisiones y bonos: commission statement per decena (Excel). Not used (2026-12-14): a sampled decena showed COMIS. = 10% of prima neta, the same rate the portal calculates. Its ACR rows ("ACRE.COMIS.R.F.", ~6.4% of the receipt) do **not** count: commission comes only from prima neta (owner, 2026-12-14).
- Calendario: same report types per month; redundant.
- Renovaciones QR, QSeguimiento: no permission.
- Turista variants, cotizaciones, inspección, training/marketing: out of scope.

## 5. Data gaps and mitigation
| Gap | Where checked | Mitigation |
|---|---|---|
| Phone | cobranza TELÉFONO empty; por vencer address line no digits; siniestros none; consulta "celular" empty (1 policy) | Keep phones from CRM/manual; maybe Consulta de pólizas per policy (sparse) |
| Email | none in any file | CRM/manual |
| RFC | not in any file; only in Consulta de pólizas / Listado de clientes (per search) | Optional per-policy scrape; not bulk |
| VIN / plates | not in bulk files (no renovadas has empty NUMERO SERIE column); in Consulta | per-policy only |
| Vehicle + model year | por vencer only (+ emitidas none) | join por vencer by póliza |
| Payment channel | not present anywhere (pagadas F.PAGO = date) | none |
| Rejected bank charges | no module | none; infer from cancellations `CANC.AFP` / overdue cobranza |
| History > 13 months | blocked by picker | first import = 13 months emitidas/pagadas/canceladas; then incremental |
| Renewals window | ±90 days per query, min today−3 months | pull monthly, rolling |
| Client key | No. asegurado in cobranza + por vencer only | link others by póliza |

## 6. Open questions
1. Does Calendario xls produce the same layouts? (not downloaded, inferred).
2. PAGO code `T` meaning (assumed trimestral; serie `01/04` supports it) and full forma-de-pago legend (footer truncated).
3. Does the 13-month floor move monthly (1st of month −12) or daily? Seen once only.
4. Can dates be typed into the picker / is there a backend request we could call directly? Network was not captured.
5. Motivo/Competencia values in no-renovadas (only 1 empty row).
6. Why por vencer "TOTAL DE OPERACIONES" = 5 vs 15 rows.
7. Multi-agent keys: this session had one agent key; unknown how multi-key accounts export.
