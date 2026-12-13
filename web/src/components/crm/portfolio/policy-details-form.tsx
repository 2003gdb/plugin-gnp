import { useId, useState, type JSX, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { fieldDef } from '@/lib/crm/portfolio-fields';
import type { ClientDocumentView, PolicyView } from '@/lib/crm/portfolio-types';
import { ListIcon } from '../icons';
import { FIELD_GRID, FormSection } from '../controls/form-section';
import { AttachedDocuments } from './attached-documents';
import { FieldRow } from './edit-field';
import {
  DETAIL_TAB_SECTIONS,
  DetailTabBar,
  tabOfSection,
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

function ExcelExtras({
  policy,
  reviewId,
  importNotes,
}: {
  policy: PolicyView;
  reviewId: string;
  importNotes: readonly string[] | undefined;
}): JSX.Element {
  return (
    <FormSection title="Datos del Excel" Icon={ListIcon}>
      <PortfolioKeyValues title="Agente" value={policy.agent_info} />
      <PortfolioKeyValues title="Más datos del Excel" value={policy.extra} />
      {importNotes === undefined ? null : (
        <div
          id={`${reviewId}-import`}
          tabIndex={-1}
          className="scroll-m-4 rounded pt-2 text-xs text-neutral-700 focus:outline-2 focus:outline-amber-700"
        >
          <p className="font-semibold">Notas de la importación</p>
          <ul className="mt-1 list-disc space-y-1 pl-4">
            {importNotes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      )}
    </FormSection>
  );
}

function tabOfField(field: string): DetailTabId {
  const section = POLICY_DETAIL_SECTIONS.find(({ fields }) => fields.some((f) => f === field));
  return section === undefined ? 'poliza' : tabOfSection(section.title);
}

export function PolicyDetailsForm({
  policy,
  people,
  reviewId,
  reviewNotes,
  cancelled,
  openCancellation,
  documents,
  agentId,
}: {
  policy: PolicyView;
  people: ReactNode;
  reviewId: string;
  reviewNotes: ReadonlyMap<string, readonly string[]>;
  cancelled: boolean;
  openCancellation?: boolean | undefined;
  documents?: readonly ClientDocumentView[] | undefined;
  agentId?: string | undefined;
}): JSX.Element {
  const target = { entity: 'policy' as const, id: policy.id, updatedAt: policy.updated_at };
  const importNotes = reviewNotes.get('import');
  const receiptHistory = buildReceiptHistory(policy.carrier_receipts);
  const hasExcelExtras =
    hasKeyValues(policy.agent_info) || hasKeyValues(policy.extra) || importNotes !== undefined;
  const [tab, setTab] = useState<DetailTabId | null>(openCancellation === true ? 'poliza' : null);
  const tabsPrefix = useId();
  const flagged = !cancelled && reviewNotes.size > 0;
  const notesByTab = new Map<DetailTabId, string[]>();
  if (flagged) {
    for (const [field, notes] of reviewNotes) {
      const id = field === 'import' ? 'mas' : tabOfField(field);
      notesByTab.set(id, [...(notesByTab.get(id) ?? []), ...notes]);
    }
  }
  const tabs: readonly DetailTab[] = [
    { id: 'poliza' as const },
    { id: 'cobro' as const },
    { id: 'recibos' as const },
    ...(hasExcelExtras ? [{ id: 'mas' as const }] : []),
  ].map((t) => ({ ...t, notes: notesByTab.get(t.id) }));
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
    const notes = reviewNotes.get(field);
    const help = FIELD_HELP[field];
    const wide = field === 'beneficiary_clause' || field === 'observations' || notes !== undefined;
    return (
      <div
        key={field}
        id={notes === undefined ? undefined : `${reviewId}-${field}`}
        tabIndex={notes === undefined ? undefined : -1}
        className={`min-w-0 ${wide ? 'col-span-full' : ''} ${notes === undefined ? '' : 'scroll-m-4 rounded-md focus:outline-2 focus:outline-offset-2 focus:outline-amber-700'}`}
      >
        <FieldRow def={{ ...def, label }} value={policy[field]} target={target} stacked />
        {help === undefined ? null : <p className="mt-1 px-2 text-xs text-neutral-600">{help}</p>}
        {notes === undefined ? null : (
          <ul className="mt-1 rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-900">
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className="@container rounded-b-lg border-t border-neutral-100">
      <DetailTabBar tabs={tabs} active={tab} prefix={tabsPrefix} onPick={setTab} />
      {tab === null ? null : (
        <div className="rounded-b-lg bg-neutral-50/40 px-3.5">
          {flagged ? (
            <div className="py-3">
              <p className="text-xs font-semibold text-neutral-800">Datos por revisar</p>
              <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                {Array.from(reviewNotes.keys(), (field) => (
                  <li key={field}>
                    <button
                      type="button"
                      className="rounded-sm py-1 text-left text-xs font-medium text-amber-900 underline underline-offset-2 hover:text-neutral-900 focus-visible:outline-2"
                      onClick={() => {
                        flushSync(() => {
                          setTab(field === 'import' ? 'mas' : tabOfField(field));
                        });
                        const target = document.getElementById(`${reviewId}-${field}`);
                        target?.focus({ preventScroll: true });
                        target?.scrollIntoView({ block: 'nearest' });
                      }}
                    >
                      Ir a {field === 'import' ? 'Notas de la importación' : fieldLabel(field)}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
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
                    excelReceipts={policy.receipts}
                  />
                ) : null}
                {id === 'mas' ? (
                  <ExcelExtras policy={policy} reviewId={reviewId} importNotes={importNotes} />
                ) : null}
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
    Object.keys(value).some((key) => !key.startsWith('_'))
  );
}
