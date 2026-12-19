import { useId, useState, type JSX, type ReactNode } from 'react';
import { fieldDef } from '@/lib/crm/portfolio-fields';
import type { ClientDocumentView, PolicyView } from '@/lib/crm/portfolio-types';
import { ListIcon } from '../icons';
import { FIELD_GRID, FormSection } from '../controls/form-section';
import { AttachedDocuments } from './attached-documents';
import { FieldRow } from './edit-field';
import {
  DETAIL_TAB_SECTIONS,
  DetailTabBar,
  tabPanelId,
  tabButtonId,
  type DetailTab,
  type DetailTabId,
} from './policy-detail-tabs';
import { PolicyReceiptsPanel } from './policy-receipt-history';
import { buildReceiptHistory, formatShortDateMx } from './policy-receipts';
import { POLICY_DETAIL_SECTIONS } from './policy-sections';
import { PortfolioKeyValues } from './section';

export { POLICY_DETAIL_SECTIONS };

const FIELD_LABELS: Readonly<Record<string, string>> = {
  start_on: 'Inicio de cobertura',
  end_on: 'Vencimiento de cobertura',
  issued_on: 'Fecha de emisión',
  new_or_renewal: 'Nueva o renovación',
  payment_channel: 'Vía de cobro',
  payment_frequency: 'Periodicidad',
  payment_status: 'Estado del pago',
  payment_date: 'Fecha de pago registrada',
  cancelled: 'Marcar como cancelada',
};

const FIELD_HELP: Readonly<Record<string, string>> = {
  issued_on: 'Día en que la aseguradora emitió la póliza.',
  payment_date:
    'Fecha registrada en los datos de la póliza. Consulta los pagos por recibo en el historial.',
};

function fieldLabel(field: string): string | undefined {
  return FIELD_LABELS[field] ?? fieldDef('policy', field)?.label;
}

function CancellationDetails({
  policy,
  cancelled,
}: {
  policy: PolicyView;
  cancelled: boolean;
}): JSX.Element {
  return (
    <>
      {cancelled && !policy.cancelled ? (
        <p className="mt-1 px-2 text-xs text-neutral-600">
          La tarjeta muestra el estado según los datos de cancelación importados.
        </p>
      ) : null}
      <PortfolioKeyValues
        value={{
          ...(policy.cancel_ot === null ? {} : { 'O.T. de cancelación': policy.cancel_ot }),
          ...(policy.cancel_date === null
            ? {}
            : { 'Fecha de cancelación': formatShortDateMx(policy.cancel_date) }),
        }}
      />
    </>
  );
}

function AdditionalPolicyData({ policy }: { policy: PolicyView }): JSX.Element {
  return (
    <FormSection title="Datos adicionales" Icon={ListIcon}>
      <PortfolioKeyValues title="Agente" value={policy.agent_info} />
      <PortfolioKeyValues title="Otros datos" value={policy.extra} />
    </FormSection>
  );
}

export function PolicyDetailsForm({
  policy,
  people,
  cancelled,
  openCancellation,
  documents,
  agentId,
}: {
  policy: PolicyView;
  people: ReactNode;
  cancelled: boolean;
  openCancellation?: boolean | undefined;
  documents?: readonly ClientDocumentView[] | undefined;
  agentId?: string | undefined;
}): JSX.Element {
  const target = { entity: 'policy' as const, id: policy.id, updatedAt: policy.updated_at };
  const receiptHistory = buildReceiptHistory(policy.carrier_receipts);
  const hasAdditionalData = hasKeyValues(policy.agent_info) || hasKeyValues(policy.extra);
  const [tab, setTab] = useState<DetailTabId | null>(openCancellation === true ? 'poliza' : null);
  const tabsPrefix = useId();
  const notesByTab = new Map<DetailTabId, string[]>();
  if (!cancelled && receiptHistory.some((r) => r.kind === 'conflicto_pago')) {
    notesByTab.set('recibos', [
      'Un recibo pagado volvió a aparecer pendiente en un reporte posterior.',
    ]);
  }
  const tabs: readonly DetailTab[] = [
    { id: 'poliza' as const },
    { id: 'cobro' as const },
    { id: 'recibos' as const },
    { id: 'observaciones' as const },
    ...(hasAdditionalData ? [{ id: 'mas' as const }] : []),
  ].map((t) => ({
    ...t,
    notes: notesByTab.get(t.id),
    filled: t.id === 'observaciones' && (policy.observations ?? '').trim() !== '',
  }));
  const sectionsOf = (id: DetailTabId): (typeof POLICY_DETAIL_SECTIONS)[number][] =>
    DETAIL_TAB_SECTIONS[id].flatMap((title) =>
      POLICY_DETAIL_SECTIONS.filter((section) => section.title === title),
    );

  function renderField(
    field: (typeof POLICY_DETAIL_SECTIONS)[number]['fields'][number],
  ): JSX.Element | null {
    const def = fieldDef('policy', field);
    if (def === undefined) return null;
    const label = fieldLabel(field) ?? def.label;
    const help = FIELD_HELP[field];
    const wide = field === 'beneficiary_clause' || field === 'observations';
    // The section is already titled Observaciones, so the box has no subtitle of its own (owner, 2026-12-19).
    const bare = field === 'observations';
    return (
      <div key={field} className={`min-w-0 ${wide ? 'col-span-full' : ''}`}>
        <FieldRow
          def={{ ...def, label }}
          value={policy[field]}
          target={target}
          stacked
          bare={bare}
        />
        {help === undefined ? null : <p className="mt-1 px-2 text-xs text-neutral-600">{help}</p>}
      </div>
    );
  }

  return (
    <div className="@container rounded-b-lg border-t border-neutral-100">
      <DetailTabBar tabs={tabs} active={tab} prefix={tabsPrefix} onPick={setTab} />
      {tab === null ? null : (
        <div className="rounded-b-lg bg-neutral-50/40 px-3.5">
          {tabs
            .filter(({ id }) => id === tab)
            .map(({ id }) => (
              <div
                key={id}
                role="region"
                id={tabPanelId(tabsPrefix, id)}
                aria-labelledby={tabButtonId(tabsPrefix, id)}
              >
                {sectionsOf(id).map(({ title, Icon, fields }) => (
                  <FormSection key={title} title={title} Icon={Icon}>
                    <div className={FIELD_GRID}>{fields.map(renderField)}</div>
                    {title === 'Datos de la póliza' ? (
                      <>
                        {people}
                        <AttachedDocuments documents={documents ?? []} agentId={agentId} />
                      </>
                    ) : null}
                    {title === 'Datos complementarios' && policy.renewal_policy_number !== null ? (
                      <PortfolioKeyValues
                        value={{ 'Póliza de renovación': policy.renewal_policy_number }}
                      />
                    ) : null}
                    {title === 'Cancelación' ? (
                      <CancellationDetails policy={policy} cancelled={cancelled} />
                    ) : null}
                  </FormSection>
                ))}
                {id === 'recibos' ? (
                  <PolicyReceiptsPanel
                    insurer={policy.insurer}
                    rows={receiptHistory}
                    registeredReceipts={policy.receipts}
                  />
                ) : null}
                {id === 'mas' ? <AdditionalPolicyData policy={policy} /> : null}
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

function hasKeyValues(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.entries(value).some(
      ([key, val]) =>
        !key.startsWith('_') &&
        val !== null &&
        val !== undefined &&
        (typeof val !== 'string' || val.trim() !== ''),
    )
  );
}
