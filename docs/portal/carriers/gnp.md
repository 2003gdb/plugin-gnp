# GNP: what its reports can give

Owner, 2026-12-14: GNP only lets you download the **last month** ("GNP solo deja descargar lo del último mes").

```
GNP portal ──► only the last month ──► portal keeps each upload
                                         │
                 history = sum of monthly uploads (cannot be pulled backwards)
```

| Report | Kind | What it means for the portal |
|---|---|---|
| Pólizas pagadas (CSV) | `paid_receipts` | Cobrado in Finanzas. A month not uploaded is lost: GNP will not give it later. |
| Pólizas pendientes (CSV) | `pending_receipts` | Por atender and Por cobrar. Latest upload wins. |
| Pólizas canceladas (CSV) | `cancelled_receipts` | Cancelled receipts. A missed month is lost too. |
| Lista_previos_renovacion | `renewals` | Upcoming renewals (45 days). Latest upload wins. |

Consequences:
- Pagados and canceladas must be uploaded **at least once a month**, or that month stays "Sin reporte" in Finanzas for good.
- Months before the first GNP paid upload (in production: 2026-12-08, covering 2026-10-08 → 2026-12-07) stay "Sin reporte".
- GNP pays César's commission **every 7 days** (owner, 2026-12-14). Finanzas keeps it in the month the client paid.
- GNP has commission statements (Desempeño › Ingresos › Estados de Cuenta, behind a second password, NIP 2). Not used: César confirmed 10% for most cases (2026-12-14), so the portal keeps calculating it.
- When a policy is cancelled, GNP takes commission back from the next weekly payment (an agent confirmed, 2026-12-15). Its canceladas report has no cause, so César picks it when he marks the policy cancelled. How much the client gets back (GNP Auto Más conditions, "Terminación anticipada"):

  | Cause | Client gets back | Finanzas discount |
  |---|---|---|
  | Client asks (selling the car included) | 80% of the unused prima | 10% of that prima neta |
  | GNP cancels | 100% of the unused prima | 10% of that prima neta |
  | Pérdida total or robo | only coverages not used in the claim | none (amount unknown) |
  | Falta de pago | nothing | none |
  | Sustitución | moves to the new policy | none |

## A receipt paid in advance can be in no report (seen 2026-12-14)

Policy 761604727 (annual renewal, period starts 21 Dec): GNP's receipt screen said "Pagado 10-12-2026", but the receipt was in no export.

```
8 Dec   pendientes: listed          10 Dec  paid in GNP
14 Dec  pendientes: gone            14 Dec  pagadas: not there (live list neither)
```

- **Rule (checked against the uploads, 2026-12-14): GNP lists a receipt as paid only once its period has started, not when it is paid.**
  - No row of the 8 Dec paid export has a period start of 8 Dec or later (latest: 7 Dec); none of the 14 Dec export has 14 Dec or later (latest: 13 Dec). The pending report does carry future periods (259 in the 14 Dec one).
  - Direct test: 8 receipts paid between 16 Nov and 7 Dec whose period starts on 9–12 Dec were not in the 8 Dec paid export, and are in the 14 Dec one. One was paid 24 days before its period started.
  - So 72 of the 316 rows in the 14 Dec export were paid before their period started (67 of 307 on 8 Dec): they show up in the first export after the period starts.
  - A receipt should therefore appear in the first paid export taken the day after its period starts. Policy 761604727 (starts 21 Dec): from 22 Dec.
- The portal does not guess: a receipt that left pending with no paid or cancelled trace shows "Pago por confirmar" in the policy's receipt history, with no alert.
- To check one in GNP: Cobranza › Consulta y pago de recibos › search by **Número de póliza** (14 digits, with zeros; by name found nothing) and press the search button (Enter does nothing). The screen is an iframe, so read it by screenshot.

## Decision: "Pago por confirmar" (2026-12-14, owner)

The portal does not know a receipt was paid when it only stops being reported as pending. It says so and asks the agent to confirm.

```
receipt was in an older pending report
  └─ not in the latest pending report
       └─ not in paid, not in cancelled   ──►  "Pago por confirmar"
```

- Shown: policy card › Recibos tab, grey badge, hover explains it. Code: `withUnconfirmedPayments` (`carrier-snapshot.ts`), read in `loadSnapshot` (`attention-queue-data.ts`).
- Not shown: Por atender (no alert), Estado pill, Finanzas. Hidden when the policy is cancelled.
- Why not "paid": the portal never infers paid from absence (`carrier-policy-status.ts`). The first fix (PR #42, commit `8ed09c8`) only stopped reading a stale pending report, which made the receipt vanish from Por atender; this label keeps it visible.
- Case that started it: 35 receipts left GNP's pending report between 8 and 14 Dec. 21 are in paid, 2 in cancelled, 12 in neither. The 12 are paid-in-advance renewals (6, period not started) and monthly receipts due 10–13 Dec that the paid list did not have yet (6).

### If it ever looks wrong

| Symptom | Likely cause |
|---|---|
| Label on a receipt that is really cancelled | The cancelled report was not uploaded in time. The label lasts until the old pending upload leaves the 120-day window, or the cancelled report arrives. |
| Label on many receipts after one upload | The pending file was partial. The import only warns (`filtered_subset_suspected`) when all rows are exigible or all are rejected, so other partial files pass. Roll back that upload (`carrier_uploads.rolled_back_at`). |
| No label where one is expected | Needs two pending uploads: with one, nothing can have left the report. |
| Label on a receipt whose period has not started | Normal: GNP lists it as paid after its period starts. It should turn into "Pagado" with the first paid upload taken after that day. |
| Label on a bank-debit receipt whose period already started (seen 14 Dec: 6 of them, periods 10–13 Dec; 13 similar ones were listed) | Checked each in GNP on 14 Dec. Two kinds: **(a)** paid on the export day, so the export did not have it yet. 4 of 6. Expected to show in the next paid upload; **not confirmed yet**. **(b)** the bank charge is not paid: "Rechazo definitivo" or "En reintento". 2 of 6. The label is wrong here, and the uploaded reports do not say which kind it is. Only GNP does: look it up (Número de póliza). |
| Quálitas | Same rule, carrier-agnostic. Not checked against real Quálitas data. |

Count what the portal flags for one agent and one carrier (`<agent>` = `agents.id`; a carrier has its own pending report, so mixing carriers gives false counts):

```sql
with prev as (
  select distinct o.external_folio f from carrier_receipt_observations o
  join carrier_uploads u on u.id = o.upload_id
  where u.agent_id = '<agent>' and u.carrier = 'gnp' and u.report_kind = 'pending_receipts'
    and u.rolled_back_at is null),
latest as (
  select o.external_folio f from carrier_receipt_observations o
  join carrier_uploads u on u.id = o.upload_id
  where u.agent_id = '<agent>' and u.carrier = 'gnp' and u.rolled_back_at is null
    and (u.report_kind in ('paid_receipts','cancelled_receipts')
         or u.id = (select id from carrier_uploads where agent_id = '<agent>' and carrier = 'gnp'
                    and report_kind = 'pending_receipts' and rolled_back_at is null
                    order by uploaded_at desc limit 1)))
select count(*) from prev where f not in (select f from latest);
```

Undo: remove the `withUnconfirmedPayments(...)` call in `loadSnapshot`. The label disappears and nothing else changes. The stale-report fix (`selectUploadScope`) stays.
