import type { JSX } from 'react';
import { ChevronIcon, NoteIcon, WarningIcon } from '../icons';
import { InfoTooltip } from '../info-tooltip';

export type DetailTabId = 'poliza' | 'cobro' | 'recibos' | 'observaciones' | 'mas';

// Section titles shown in each tab. Recibos and Más hold receipt history and additional data blocks.
export const DETAIL_TAB_SECTIONS: Readonly<Record<DetailTabId, readonly string[]>> = {
  poliza: ['Datos de la póliza', 'Cancelación', 'Vigencia', 'Datos complementarios'],
  cobro: ['Cobro', 'Prima y comisión'],
  recibos: [],
  observaciones: ['Observaciones'],
  mas: [],
};

export const DETAIL_TAB_LABELS: Readonly<Record<DetailTabId, string>> = {
  poliza: 'Póliza',
  cobro: 'Cobro',
  recibos: 'Recibos',
  observaciones: 'Observaciones',
  mas: 'Más',
};

const TAB_IDS: readonly DetailTabId[] = ['poliza', 'cobro', 'recibos', 'observaciones', 'mas'];

export function tabOfSection(title: string): DetailTabId {
  return TAB_IDS.find((id) => DETAIL_TAB_SECTIONS[id].includes(title)) ?? 'poliza';
}

export interface DetailTab {
  readonly id: DetailTabId;
  readonly notes?: readonly string[] | undefined;
  /** The tab already has content from the agent: shows a small note icon. */
  readonly filled?: boolean | undefined;
}

export const tabButtonId = (prefix: string, id: DetailTabId): string => `${prefix}-tab-${id}`;
export const tabPanelId = (prefix: string, id: DetailTabId): string => `${prefix}-panel-${id}`;

// Each tab opens its own panel. All start closed; pressing the open tab again closes it.
function TabButton({
  tab,
  open,
  prefix,
  onToggle,
  describedBy,
}: {
  readonly tab: DetailTab;
  readonly open: boolean;
  readonly prefix: string;
  readonly onToggle: () => void;
  readonly describedBy?: string | undefined;
}): JSX.Element {
  return (
    <button
      id={tabButtonId(prefix, tab.id)}
      type="button"
      aria-expanded={open}
      aria-controls={tabPanelId(prefix, tab.id)}
      aria-describedby={describedBy}
      onClick={onToggle}
      className={`inline-flex min-h-8 shrink-0 items-center gap-1.5 border-b-2 px-2.5 py-1.5 text-xs focus-visible:outline-2 focus-visible:-outline-offset-2 ${
        open
          ? 'border-neutral-900 font-semibold text-neutral-900'
          : 'border-transparent font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
      }`}
    >
      {tab.notes === undefined ? null : (
        <span className="text-red-600 [&>svg]:size-3.5">
          <WarningIcon />
        </span>
      )}
      {DETAIL_TAB_LABELS[tab.id]}
      {tab.filled === true ? (
        <span className="text-neutral-500 [&>svg]:size-3.5">
          <NoteIcon />
          <span className="sr-only">con notas</span>
        </span>
      ) : null}
      <span aria-hidden className={`[&>svg]:size-3.5 ${open ? '-rotate-90' : 'rotate-90'}`}>
        <ChevronIcon />
      </span>
    </button>
  );
}

export function DetailTabBar({
  tabs,
  active,
  prefix,
  onPick,
}: {
  readonly tabs: readonly DetailTab[];
  readonly active: DetailTabId | null;
  readonly prefix: string;
  readonly onPick: (id: DetailTabId | null) => void;
}): JSX.Element {
  return (
    <div
      role="group"
      aria-label="Detalles de la póliza"
      className={`flex gap-1 overflow-x-auto overflow-y-hidden px-2 ${active === null ? '' : 'border-b border-neutral-200/70'}`}
    >
      {tabs.map((tab) => {
        const toggle = (): void => {
          onPick(active === tab.id ? null : tab.id);
        };
        const { notes } = tab;
        if (notes === undefined) {
          return (
            <TabButton
              key={tab.id}
              tab={tab}
              open={active === tab.id}
              prefix={prefix}
              onToggle={toggle}
            />
          );
        }
        return (
          <InfoTooltip
            key={tab.id}
            content={
              <>
                <span className="block font-semibold">Recibos por revisar</span>
                <span role="list" className="mt-1 block max-h-40 list-disc overflow-y-auto pl-4">
                  {notes.map((note) => (
                    <span role="listitem" className="list-item" key={note}>
                      {note}
                    </span>
                  ))}
                </span>
              </>
            }
          >
            {(descriptionId) => (
              <TabButton
                tab={tab}
                open={active === tab.id}
                prefix={prefix}
                onToggle={toggle}
                describedBy={descriptionId}
              />
            )}
          </InfoTooltip>
        );
      })}
    </div>
  );
}
