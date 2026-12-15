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

## A receipt paid in advance can be in no report (seen 2026-12-14)

Policy 761604727 (annual renewal, period starts 21 Dec): GNP's receipt screen said "Pagado 10-12-2026", but the receipt was in no export.

```
8 Dec   pendientes: listed          10 Dec  paid in GNP
14 Dec  pendientes: gone            14 Dec  pagadas: not there (live list neither)
```

- In the 14 Dec paid export no row has a period that starts after the export day; the pending one has 259. So GNP seems to list a receipt as paid only when its period starts (not proven; check after 21 Dec).
- The portal does not guess: a receipt that left pending with no paid or cancelled trace shows "Pago por confirmar" in the policy's receipt history, with no alert.
- To check one in GNP: Cobranza › Consulta y pago de recibos › search by **Número de póliza** (14 digits, with zeros; by name found nothing) and press the search button (Enter does nothing). The screen is an iframe, so read it by screenshot.
