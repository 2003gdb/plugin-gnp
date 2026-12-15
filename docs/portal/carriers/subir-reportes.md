# Qué reportes subir y cada cuándo

Guía corta para el agente (y para explicarla). Se baja cada reporte del portal de la aseguradora y se sube en el portal.

```
portal aseguradora ──► descargar reporte ──► subir en el portal ──► Por atender · Pólizas · Finanzas
```

Regla de oro: **lo que no se sube, el portal no lo sabe.** Un mes sin reportes de pagos sale como "Sin reporte" en Finanzas.

## Quálitas

Formato: siempre **XLS** (ícono de Excel). Detalle de columnas en [`qualitas.md`](qualitas.md).

### Primera vez (carga inicial)

| # | Menú | Rango a elegir |
|---|---|---|
| 1 | Reportes › Pólizas emitidas | 1.º del mismo mes del año pasado → hoy (lo máximo: 13 meses) |
| 2 | Reportes › Pólizas pagadas | igual que el 1 |
| 3 | Reportes › Pólizas canceladas | igual que el 1 |
| 4 | Administración › Pólizas por cobrar | no tiene rango |
| 5 | Reportes › Pólizas por vencer | 1.º de este mes → fin del mes +2 (máximo 90 días) |
| 6 | Reportes › Pólizas renovadas | hoy − 3 meses → hoy (máximo 90 días) |
| 7 | Reportes › Pólizas no renovadas | igual que el 6 |

Ejemplo con fecha 14 dic 2026: 1–3 = 1 dic 2025 → 14 dic 2026; 5 = 1 dic 2026 → 28 feb 2027; 6–7 = 14 sep → 14 dic 2026.

### Rutina

| Cada cuándo | Qué archivo | Por qué |
|---|---|---|
| **Cada semana** | Pólizas por cobrar (#4) | Llena Por atender. Solo muestra de hoy al próximo mes. |
| **Cada mes**, primeros días | Emitidas, pagadas y canceladas del mes anterior (#1–3) | Mantiene Finanzas al día. Quálitas guarda 13 meses: si se pasa un mes, no se pierde. |
| **Cada mes** | Por vencer, renovadas y no renovadas (#5–7) | Renovaciones. Solo deja ver ±90 días. |
| **3 veces al mes** (o juntas cada mes) | Ingresos y gráficas › Comisiones y bonos: un Excel por decena | Comisión real pagada. **El portal todavía no lo lee** (cambio pendiente). |

## GNP

Formato: CSV (y un XLSX para renovaciones). **GNP solo deja bajar el último mes**: lo que no se sube a tiempo se pierde. Detalle en [`gnp.md`](gnp.md).

| Cada cuándo | Qué archivo | Por qué |
|---|---|---|
| **Cada semana** | Pólizas pendientes (CSV) | Llena Por atender y Por cobrar. |
| **Cada mes, sin falta** | Pólizas pagadas (CSV) | Cobrado en Finanzas. Mes no subido = mes perdido. |
| **Cada mes, sin falta** | Pólizas canceladas (CSV) | Recibos cancelados. Mes no subido = mes perdido. |
| **Cada mes** | Lista_previos_renovacion (XLSX) | Renovaciones de los próximos 45 días. |

Comisiones de GNP: no se suben. César confirmó 10% en la mayoría de los casos y el portal la calcula.

## Resumen rápido

| | Cada semana | Cada mes | Primera vez |
|---|---|---|---|
| Quálitas | Por cobrar | Emitidas, pagadas, canceladas, por vencer, renovadas, no renovadas (+ comisiones) | Los 7 reportes con su rango máximo |
| GNP | Pendientes | Pagadas, canceladas, previos de renovación | Los 4 (solo hay el último mes) |
