# Plan: una sola carga para reportes de GNP y Quálitas

> Estado: **auditado y revisado** (2026-12-13, auditoría con `Claude-workflow/commands/audit.md`, ver sección 11). Nada programado todavía.
> Decisión del dueño: opción A, cada reporte subido actualiza el CRM (ver `product-goal`, 2026-12-13).
> Mapas de portal: [GNP](https://github.com/eamorales-ETE/insurance-agent-platform/blob/main/docs/01-architecture/portal/gnp-intermediarios.md) ·
> [Quálitas](carriers/qualitas.md) · [Latino](carriers/latino.md) (sin datos aún, fuera de esta entrega).

## 1. Qué queremos

César arrastra uno o varios archivos de GNP **o** de Quálitas al mismo botón. El portal:

1. reconoce solo de qué aseguradora y de qué reporte es cada archivo;
2. actualiza lo que el CRM muestra (Por atender, pólizas, recibos, renovaciones);
3. si algo no se reconoce o falta un archivo del juego recomendado, lo dice en palabras simples.

Sumar otra aseguradora después (Latino, AXA…) debe ser: **una carpeta nueva + una línea en el registro**, sin tocar el
núcleo, la ruta ni la UI. Sin columnas nuevas en la base por cada aseguradora.

## 2. Cómo está hoy (verificado en el código y en producción)

```
subir ─► route.ts ─► parseCarrierFile ─► .xlsx → renovaciones GNP / .csv → cobranza GNP
                                       └► stage_gnp_carrier_upload_batch ─► gnp_observations (0 filas en prod)
Por atender ◄── carrier_uploads / carrier_receipt_observations / carrier_renewal_observations
                (llenadas por apply_carrier_upload; última carga 2026-12-08; nadie la llama hoy)
```

Problemas:
- La carga actual va al piloto solo-GNP y **no actualiza** lo que ve César.
- `index.ts` elige parser por formato (ZIP o `.xlsx` → renovaciones GNP, resto → cobranza GNP); `detector.ts` tiene las columnas de GNP adentro (545 líneas).
- `values.ts` mezcla utilidades generales con reglas de GNP (14 y 12 dígitos).
- SQL: nombre visible de aseguradora en un `case`; `report_kind` y estatus de renovación son listas cerradas con
  términos de GNP; no hay dónde guardar columnas propias de una aseguradora.
- Archivos de Quálitas son `.xls` viejo (BIFF8, verificado en los 8). `exceljs` no los lee.

## 3. Comparación de datos (rubros) → modelo común

| Dato común | GNP | Quálitas | Dónde se guarda |
|---|---|---|---|
| Recibo pendiente | Pólizas pendientes (CSV) | Pólizas por cobrar (`.xls`) | `carrier_receipt_observations` |
| Recibo pagado | Pólizas pagadas (CSV) | Pólizas pagadas (`.xls`, deduplicar por recibo) | igual |
| Recibo cancelado | Pólizas canceladas (CSV, por recibo) | — | igual |
| Póliza cancelada (con causa) | — | Pólizas canceladas (`.xls`, por póliza) | **nuevo** `carrier_policy_observations` (solo cancelaciones) |
| Cartera (pólizas emitidas) | — | Pólizas emitidas (`.xls`, ~13 meses) | `issued_policies` (decisión 2026-12-13: "también hay que poder aceptar las emitidas") |
| Renovación próxima | Lista_previos_renovacion (45 días) | Pólizas por vencer (≤90 días) | `carrier_renewal_observations` |
| Renovada (vieja → nueva) | misma lista (`Póliza renovada`) | Pólizas renovadas | igual |
| No renovada (motivo) | `CANCELADA NO RENOVABLE` + motivo | Pólizas no renovadas | igual (reusa `cancelada_no_renovable`) |
| Rechazo bancario | dentro de pendientes | **no existe** | — |
| Conducto (domiciliado / agente) | sí | **no existe** → `unknown` | columna `channel` |
| Número de póliza | 14 dígitos (a veces 9 sin ceros) | 10 dígitos (+ endoso 6; a veces llave 18 = ramo+póliza+endoso) | `policy_number` + `extra.endorsement` |
| Folio de recibo | 12 dígitos | 10 dígitos (`CTRL. NUM`) | `external_folio` |
| Cliente | nombre | nombre + No. asegurado (10 dígitos, solo en 2 archivos) | `client_name` + `extra.client_code` |
| Vehículo | descripción sin año | descripción + año (por vencer) | `vehicle_description` + `extra.model_year` |
| Teléfono / correo / RFC | no | no (columna teléfono vacía) | — |

Pólizas de Quálitas ya en la base: 81 de 10 dígitos → el número coincide sin transformación.

## 4. Diseño del código

```
lib/carrier-import/
  core/            sin nombres de aseguradoras
    read-csv.ts      (actual csv.ts)
    read-sheet.ts    xlsx y xls → filas de texto (una sola entrada para ambos formatos)
    header-row.ts    busca la fila de encabezado (salta preámbulo, corta en totales/vacío)
    values.ts        fechas, dinero, nombres, ramo, utilidades comunes
    guardrails.ts, hash.ts, phone.ts
  types.ts         modelo común (+ PolicyObservation, + extra)
  registry.ts      [gnp, qualitas]  ← única lista de aseguradoras
  detect.ts        prueba cada ReportSpec del registro; elige la mejor o “no reconocido”
  parse.ts         parseCarrierFile: leer → detectar → spec.toObservations
  carriers/
    gnp/       index.ts (CarrierSpec), reports/*.ts (un archivo por reporte), ids.ts, status.ts
    qualitas/  igual
```

Contrato por aseguradora (lo único que se escribe para sumar una):

```ts
interface CarrierSpec {
  id: CarrierId;              // 'gnp' | 'qualitas' | ...
  label: string;              // 'GNP', 'Quálitas'
  aliases: string[];          // 'Qualitas', 'QUALITAS'… para comparar aseguradora sin acentos
  reports: ReportSpec[];
}
interface ReportSpec {
  kind: CarrierReportKind;    // lista común cerrada: pending/paid/cancelled_receipts, renewals, policy_cancellations, issued_policies
  sourceReport: string;       // propio de la aseguradora (ej. 'qualitas_por_cobrar'), solo informativo
  title: string;              // 'Pólizas por cobrar' — se usa en mensajes al agente
  screen: string;             // 'Administración › Pólizas por cobrar' — dónde descargarlo
  recommended: boolean;       // parte del juego mínimo
  files: ('csv' | 'xlsx' | 'xls')[];
  columns: ColumnSpec[];      // encabezado exacto + alias + posición opcional
  fingerprint: string[];      // encabezados que lo distinguen de otros reportes
  toObservations(rows): ParseResult;
}
```

Reglas:
- Detección por contenido, nunca por nombre de archivo ni extensión. La extensión solo decide el lector.
- Empates o puntaje bajo → “no reconocido” (no adivina). Se mantiene la capa de confirmación manual que ya existe.
- Casos raros (Quálitas “por vencer” = 2 filas por póliza) se resuelven dentro de su parser, no en el núcleo.
- Ningún archivo pasa de 300 líneas (los parsers actuales de GNP de 535 y 592 se dividen por reporte).
- Errores por fila sin datos personales (como hoy: fila, columna, código).

## 5. Base de datos (una migración aditiva, con guardas de existencia)

1. **Sin tabla `carriers`.** El registro en TS manda `insurer_label` (la RPC ya lo acepta, `:163`) y alias.
2. **`report_kind` sigue cerrado** a los tipos comunes + `policy_cancellations` + `issued_policies`. Tipo desconocido → error en SQL
   (hoy cae al vacío y guarda una carga con 0 filas). `carrier_uploads.source_report` (texto) guarda el reporte original.
3. **Una sola llave de póliza** para todas: si es solo dígitos, quitar ceros a la izquierda. Reemplaza
   `gnp_policy_number_key`. Llave de aseguradora sin acentos ni mayúsculas (“Quálitas” = “Qualitas”).
   Índices por `(agent_id, insurer_key, policy_key)`.
4. `extra jsonb not null default '{}'` en las tablas de observaciones (endoso, código de cliente, año, causa…).
5. `carrier_renewal_observations`: `raw_carrier_status`; `start_on` opcional. Sin estatus nuevos.
6. **`carrier_policy_observations` solo para cancelaciones de póliza** (Quálitas). La cancelación se **muestra**
   desde la observación, como ya se hace con recibos: la carga **no escribe** `policies` cancelada. Así el
   “deshacer carga” queda correcto y no se tocan datos del agente.
7. Índice de expresión `(agent_id, search_norm(name))` en contactos (la RPC hoy recorre todos por cada póliza nueva).
8. RPC `apply_carrier_upload`:
   - compara por llave de aseguradora + llave de póliza (no duplica pólizas, regla 2026-12-10);
   - nombre con `�` → no crea contacto por coincidencia de nombre; queda para “Unir en uno”;
   - nunca sobrescribe campos del agente (regla actual).
9. Después de limpiar duplicados: índice único en pólizas `(agent_id, insurer_key, policy_key)`.
   Hecho en `20261213130000_policy_unique_key`: en cada grupo queda la póliza más vieja; toma de las otras
   los campos vacíos, la cancelación, notas, seguimientos, documentos y roles que le falten. Los contactos
   no se borran (se juntan con "Unir en uno"). Capturar a mano un número repetido muestra
   "Ya tienes una póliza con ese número en esa aseguradora".
10. Piloto `gnp_observation_*` (0 filas): se borra en una migración posterior, ya probada la nueva carga.

## 6. Ruta, Por atender y UI

- `route.ts` llama `apply_carrier_upload_batch`. Se ajustan esquemas de respuesta (la RPC de aplicar no devuelve
  `withdrawn` ni conteos de coincidencias) y pantallas de resultado.
- “Deshacer carga” usa `rollback_carrier_upload` (hoy llama al retiro del piloto).
- Límite por agente: 1 carga a la vez + tope por minuto.
- `buildApplyUploadPayload` deja de rellenar `carrier ?? 'gnp'` y `report_kind ?? 'pending_receipts'`: si falta, error.
- **Por atender:**
  - lee solo la última carga por (aseguradora, reporte) para reportes tipo foto (pendientes, por vencer) y una
    ventana de fechas para pagados/cancelados (hoy lee todo el historial en cada visita);
  - todo se cruza por (aseguradora, llave de póliza) — hoy cruza por número crudo y las pólizas GNP de 9 dígitos no ligan;
  - “última carga” por aseguradora;
  - lee `carrier_policy_observations` para mostrar “Cancelada” con su causa.
- Un solo botón; acepta `.csv`, `.xlsx`, `.xls`. Mensajes:

| Caso | Mensaje |
|---|---|
| Archivo no reconocido | “No reconocimos *archivo.xls*. Sube uno de: GNP · Pólizas pendientes, … / Quálitas · Pólizas por cobrar, …” |
| Juego incompleto | “De Quálitas falta *Pólizas pagadas* (Reportes › Pólizas pagadas)”. Avisa, no bloquea |
| Archivo ya subido | “Ya estaba cargado” |
| Vacío / muy grande / dañado | Mensaje por archivo; los demás siguen |
| Fallo al guardar | Nada se guarda (transacción); “No se pudo guardar. Intenta de nuevo.” + log con código |

- Log de archivos no reconocidos (firma de encabezados, sin datos) para notar si una aseguradora cambia su export.

## 7. Juego recomendado por aseguradora

- **GNP:** Pólizas pendientes, Pólizas pagadas, Pólizas canceladas, Lista_previos_renovacion.
- **Quálitas:** Pólizas por cobrar, Pólizas pagadas, Pólizas canceladas, Pólizas por vencer, Pólizas renovadas,
  Pólizas no renovadas, Pólizas emitidas.
- Fuera de esta entrega: Quálitas Siniestros; Latino.

## 8. Pruebas

- Unidad por reporte con archivos sintéticos en `carriers/*/fixtures/`. Archivos reales nunca entran al repo.
- Detector: cada fixture se reconoce como su reporte y ningún otro; archivo ajeno → no reconocido.
- Trampas Quálitas: preámbulo, encabezado corrido, totales, 2 filas por registro, filas duplicadas idénticas (se
  quitan; duplicados distintos siguen bloqueando), `�` en nombres, montos negativos, llave de 18 dígitos.
- GNP: pruebas actuales en verde sin cambio de resultado.
- SQL automatizadas en copia local: mismo archivo dos veces, deshacer carga, sin pólizas duplicadas,
  “Qualitas” vs “Quálitas”, tipo desconocido → error.
- Por atender con filas de Quálitas y pólizas GNP de 9 dígitos.
- Manual: los archivos reales en el portal local; luego **dry run en producción + OK del dueño**.

## 9. Orden de trabajo

1. Reorganizar TS (núcleo, registro, `carriers/gnp`) sin cambiar resultados.
2. Lector `.xls` endurecido + buscador de fila de encabezado; parsers y fixtures de Quálitas.
3. Migración (puntos 5.2–5.8) con guardas.
4. Limpieza de duplicados → índice único (5.9).
5. Por atender (sección 6).
6. Ruta + UI + deshacer + límite por agente.
7. Pruebas SQL y de Por atender → dry run en producción → OK → aplicar.

## 10. Decisiones abiertas

1. **Lector `.xls`:** SheetJS de su CDN oficial (la de npm 0.18.5 tiene fallas conocidas), versión fijada con hash,
   solo servidor, solo para `.xls`, primera hoja, sin fórmulas/HTML, tope de filas. `exceljs` sigue para `.xlsx`.
2. **Tamaño de petición:** Vercel limita el cuerpo (~4.5 MB, por verificar); hoy el tope es 20 archivos × 15 MB.
   Opción: subir archivo por archivo desde el navegador.
3. Quálitas no da conducto ni rechazos: Por atender mostrará cobranza vencida y cancelación por falta de pago (`CANC.AFP`).

## 11. Auditoría (2026-12-13)

| Criterio | Resultado | Qué cambió en el plan |
|---|---|---|
| Escalabilidad | FAILED → corregido | Por atender lee última carga / ventana, no todo el historial; índices por aseguradora |
| Arquitectura | PARTIAL → corregido | Lista de aseguradoras solo en TS; sin tabla `carriers` ni llave por aseguradora en SQL |
| Mantenimiento | PARTIAL → corregido | `report_kind` común cerrado + `source_report`; tipo desconocido → error |
| Operación | PARTIAL → corregido | Deshacer con `rollback_carrier_upload`; la carga no escribe cancelaciones en pólizas; log de no reconocidos |
| Pruebas | PARTIAL → corregido | Pruebas SQL y de Por atender añadidas |
| Seguridad | PARTIAL → corregido | Límite por agente; lector `.xls` endurecido; tope descomprimido `.xlsx` |
| Stack | PASSED | SheetJS fijado con hash, solo `.xls` |

Recortado por sobreingeniería: tabla `carriers`, llave de póliza por aseguradora, `rowsPerRecord` genérico,
estatus `no_renovada` y Latino en esta entrega.

## 12. Contrato entre código y base (fijo para la implementación)

Decisión 2026-12-13: los archivos se suben **uno por petición** desde el navegador (evita el límite de cuerpo de
Vercel); el lote sigue siendo una sola confirmación para el agente.

`CarrierReportKind` (TS y SQL, lista cerrada):
`pending_receipts | paid_receipts | cancelled_receipts | renewals | policy_cancellations | issued_policies`.

Payload por archivo a `apply_carrier_upload_batch` (`p_files` = arreglo de estos):

```jsonc
{
  "carrier": "qualitas",              // id del registro TS, obligatorio (sin default)
  "insurer_label": "Quálitas",        // obligatorio; nombre visible de la aseguradora
  "report_kind": "pending_receipts",  // obligatorio; lista cerrada; desconocido → error SQL 22023
  "source_report": "qualitas_por_cobrar",
  "file_name": "…", "file_sha256": "…", "header_signature": "…",
  "detection_mode": "exact" | "fallback_confirmed",
  "counts": {}, "guardrails": [], "row_errors": [],
  "receipts":  [ /* filas de recibo actuales + "extra": {} */ ],
  "renewals":  [ /* filas de renovación actuales + "raw_carrier_status", "extra": {}; start_on puede ser null */ ],
  "policy_cancellations": [ {
    "policy_number": "…", "client_name": "…", "client_name_key": "…",
    "cancelled_on": "YYYY-MM-DD", "cause_code": "CANC.AFP", "cause_text": "…",
    "premium_centavos": -123456, "currency": "MXN", "payment_frequency": "M",
    "source_row_number": 17, "extra": { "endorsement": "000123" }
  } ],
  "issued_policies": [ {
    "policy_number": "…", "endorsement": "000000", "line": "autos", "client_name": "…", "client_name_key": "…",
    "issued_on": "YYYY-MM-DD", "start_on": "YYYY-MM-DD", "premium_centavos": 1245371, "currency": "MXN",
    "source_row_number": 18, "extra": { "tipo_operacion": "Poliza", "usuario": "MAESTRA" }
  } ]
}
```

SQL nuevo:
- `public.insurer_key(text)`: minúsculas, sin acentos (`translate`, sin extensión), sin espacios extra.
- `public.policy_number_key(text)`: si solo dígitos → sin ceros a la izquierda (`'0'` si queda vacío); si no, `btrim`.
  Reemplaza a `gnp_policy_number_key` en todas las comparaciones.
- `carrier_uploads.source_report text`; `report_kind` check con la lista cerrada de arriba.
- `extra jsonb not null default '{}'` en `carrier_receipt_observations` y `carrier_renewal_observations`;
  `carrier_renewal_observations.raw_carrier_status text`, `start_on` nullable.
- `carrier_policy_observations` (id, upload_id, agent_id, carrier, report_kind in ('policy_cancellations', 'issued_policies'),
  policy_number, client_name, client_name_key, cancelled_on, cause_code, cause_text, premium_centavos, currency,
  payment_frequency, extra, source_row_number, observed_at; unique (upload_id, source_row_number); FK a carrier_uploads;
  RLS + solo service_role), borrada por `rollback_carrier_upload`.
- Respuesta de `apply_carrier_upload` (por archivo): `{ upload_id, already_imported, counts: { observations,
  new_contacts, new_policies, updated_policies } }`.
- `issued_policies`: toda fila (póliza y endosos) es una observación (el endoso va en `extra.endorsement`; `issued_on`,
  `start_on` y `line` también en `extra`). Solo las filas base (endoso `000000`; si hay varias por póliza, la de mayor
  `issued_on`) tocan `policies`: póliza existente → solo llena campos vacíos (`issued_on`, `start_on`, `total_premium`,
  `line`); póliza faltante → se crea con su contacto, igual que con recibos. Póliza que solo aparece con endosos y no
  existe → se crea con nombre, número y ramo (fechas y prima del endoso no son de la póliza). Los endosos nunca cambian
  una póliza que ya existe.
  No entra a "Por atender". `end_on` no se infiere.
