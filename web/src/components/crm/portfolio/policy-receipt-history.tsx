import type { JSX } from 'react';
import { receiptText, type PolicyView } from '@/lib/crm/portfolio-types';
import { WarningIcon } from '../icons';
import type { ReceiptDisplayKind, ReceiptDisplayRow } from './policy-receipts';
import { PortfolioKeyValues } from './section';

const BADGE_STYLE: Record<ReceiptDisplayKind, string> = {
  rechazado: 'bg-red-50 text-red-700',
  exigible: 'bg-amber-50 text-amber-800',
  conflicto_pago: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
  por_confirmar: 'bg-white text-neutral-700 ring-1 ring-neutral-300',
  proximo: 'bg-neutral-100 text-neutral-600',
  pagado: 'bg-emerald-50 text-emerald-700',
  cancelado: 'bg-neutral-100 text-neutral-500 line-through',
};

export function PolicyReceiptHistory({
  insurer,
  rows,
}: {
  readonly insurer: string;
  readonly rows: readonly ReceiptDisplayRow[];
}): JSX.Element {
  return (
    <div>
      <p className="label-caps mb-1.5 font-medium text-neutral-400">
        Recibos reportados ({insurer})
      </p>
      <ul className="divide-y divide-neutral-100">
        {rows.map((r) => (
          <li key={r.key} className="py-1.5 text-xs tabular-nums">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                <span
                  title={r.hint ?? undefined}
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${BADGE_STYLE[r.kind]}`}
                >
                  {r.kind === 'conflicto_pago' ? <WarningIcon /> : null}
                  {r.badge}
                </span>
                <span className="break-all text-neutral-700">{r.folioLabel}</span>
                {r.dateLabel === null ? null : (
                  <span className="text-neutral-500">{r.dateLabel}</span>
                )}
              </div>
              {r.amountLabel === null ? null : (
                <span className="shrink-0 font-medium text-neutral-900">{r.amountLabel}</span>
              )}
            </div>
            {r.kind === 'conflicto_pago' && r.hint !== null ? (
              <p className="mt-1 text-[11px] leading-relaxed text-amber-900">{r.hint}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PolicyReceiptsPanel({
  insurer,
  rows,
  registeredReceipts,
}: {
  readonly insurer: string;
  readonly rows: readonly ReceiptDisplayRow[];
  readonly registeredReceipts: PolicyView['receipts'];
}): JSX.Element {
  const registered = Array.isArray(registeredReceipts) ? registeredReceipts : [];
  const empty = rows.length === 0 && registered.length === 0;
  return (
    <div className="space-y-4 py-4">
      {rows.length > 0 ? <PolicyReceiptHistory insurer={insurer} rows={rows} /> : null}
      {registered.length > 0 ? (
        <PortfolioKeyValues
          title="Recibos registrados"
          value={Object.fromEntries(
            registered.map((r, i) => [`Recibo ${String(i + 1)}`, receiptText(r)]),
          )}
        />
      ) : null}
      {empty ? <p className="text-xs text-neutral-600">Sin recibos reportados</p> : null}
    </div>
  );
}
