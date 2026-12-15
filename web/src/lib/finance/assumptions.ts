// What Finanzas assumes until César confirms it (owner, 2026-12-13: "asumamos lo mas probable ...
// que quede como pendiente para cambiarlo luego"). Change these here once he answers.

/**
 * Commission when the policy has no Comisión: the insurer average, 10% of prima neta.
 * Owner, 2026-12-14: César confirmed 10% for most cases, on prima neta only (Quálitas ACR lines do
 * not count).
 */
export const DEFAULT_COMMISSION_RATE = 0.1;

/**
 * Months between the client paying a receipt and the commission coming in. Owner, 2026-12-14: "a
 * César le entra el cobro cuando el cliente paga": the same month. Owner, 2026-12-14: GNP pays every 7
 * days, Quálitas every 10 days (per decena); at most a few days late, so the month stays the same.
 */
export const DEPOSIT_DELAY_MONTHS = 0;

/**
 * Owner, 2026-12-15: when a policy is cancelled GNP takes commission back from the next weekly
 * payment. Assumed 10% of the prima neta returned to the client (see `clawbackFor`).
 */
export const CLAWBACK_RATE = 0.1;

/**
 * Share of the unused prima neta the client gets back, by cancellation cause (GNP Auto Más general
 * conditions, "Terminación anticipada"): 80% when the client asks (selling the car included), 100%
 * when the insurer cancels. Falta de pago, pérdida total (only untouched coverages, amount unknown)
 * and sustitución are not here: no discount.
 */
export const REFUNDED_SHARE: Readonly<Record<string, number>> = {
  a_peticion: 0.8,
  aseguradora: 1,
};
