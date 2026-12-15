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
