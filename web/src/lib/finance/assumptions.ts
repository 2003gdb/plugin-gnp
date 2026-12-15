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

/*
 * PENDING (César): whether a cancelled policy returns commission already paid. Assumed it keeps it
 * and only loses the receipts after the cancellation (see `receiptsForPolicy`).
 */
