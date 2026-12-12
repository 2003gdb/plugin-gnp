'use client';

// Momento 2: Ultra-minimalist Linear-style Attention Queue.
import { useEffect, useState, type Dispatch, type JSX, type SetStateAction } from 'react';
import { z } from 'zod';
import { isFiltered, listHref, type ListQuery, type Tab } from '@/lib/crm/list-query';
import type { AttentionQueue } from '@/lib/crm/attention-queue';
import { AttentionGroup, UrgentWinCard } from './attention-group';
import { AttentionRow, type PhoneSavedPayload } from './attention-row';
import { ConfettiCanvas } from './confetti-canvas';
import {
  computeUrgentProgress,
  duplicateReceiptKeys,
  groupQueueEntries,
  toQueueEntries,
  type AttentionSubFilter,
  type QueueEntry,
  type UrgentProgress,
} from './helpers';
import { createUndoToastController, UndoToast, type ToastNotice } from './undo-toast';
import { useQueueToggle } from './use-queue-toggle';

interface Props {
  readonly queue: AttentionQueue;
  readonly entries?: readonly QueueEntry[] | undefined;
  readonly setEntries?: Dispatch<SetStateAction<QueueEntry[]>> | undefined;
  readonly query: ListQuery;
  readonly api: string;
  readonly readOnly: boolean;
  readonly casePath: string;
  readonly onOpenClient: (contactId: string, preferredTab?: Tab) => void;
  readonly onPrefetchClient: (contactId: string) => void;
  readonly onOpenUpload?: (() => void) | undefined;
  readonly onUrgentCountChange?: ((count: number) => void) | undefined;
}

function useUndoToast(): {
  readonly notice: ToastNotice | null;
  readonly show: (message: string, undo?: () => void) => void;
  readonly runUndo: () => void;
} {
  const [notice, setNotice] = useState<ToastNotice | null>(null);
  const [controller] = useState(() =>
    createUndoToastController({
      onChange: setNotice,
      schedule: (callback, delayMs) => window.setTimeout(callback, delayMs),
      cancel: (timerId) => {
        window.clearTimeout(timerId);
      },
    }),
  );

  useEffect(
    () => () => {
      controller.dispose();
    },
    [controller],
  );

  return { notice, show: controller.show, runUndo: controller.runUndo };
}

function EmptyQueueState(props: {
  readonly hasAnyUpload: boolean;
  readonly readOnly: boolean;
  readonly onOpenUpload?: (() => void) | undefined;
}): JSX.Element {
  return (
    <div className="flex flex-col items-center justify-center gap-2.5 px-5 py-16 text-center">
      <p className="text-[14px] font-medium text-neutral-900">
        {props.hasAnyUpload ? 'Todo al día' : 'Aún no hay reportes cargados'}
      </p>
      <p className="max-w-sm text-xs text-neutral-500">
        {props.hasAnyUpload
          ? 'No tienes pagos rechazados, renovaciones ni cobros pendientes por atender.'
          : 'Sube tus reportes de aseguradora (.csv o .xlsx) para ver a quién contactar primero.'}
      </p>
      {!props.hasAnyUpload && !props.readOnly && props.onOpenUpload !== undefined ? (
        <button
          type="button"
          onClick={props.onOpenUpload}
          className="press mt-1 rounded-md bg-neutral-900 px-3.5 py-1.5 text-xs font-medium text-white transition-[background-color,transform] duration-150 hover:bg-neutral-800"
        >
          Subir datos
        </button>
      ) : null}
    </div>
  );
}

interface RowListProps {
  readonly list: readonly QueueEntry[];
  readonly duplicateKeys: ReadonlySet<string>;
  readonly cueKey: string | null;
  readonly completing: ReadonlySet<string>;
  readonly leaving: ReadonlySet<string>;
  readonly editPhoneKey: string | null;
  readonly readOnly: boolean;
  readonly casePath: string;
  readonly onToggle: (entry: QueueEntry) => void;
  readonly onOpenClient: (contactId: string, preferredTab?: Tab) => void;
  readonly onPrefetchClient: (contactId: string) => void;
  readonly onCue: (itemKey: string) => void;
  readonly onStartEditPhone: (itemKey: string) => void;
  readonly onCancelEditPhone: () => void;
  readonly onPhoneSaved: (payload: PhoneSavedPayload) => void;
  readonly onNotify: (message: string) => void;
}

function AttentionRowList(props: RowListProps): JSX.Element {
  return (
    <ul className="list-none">
      {props.list.map((entry) => (
        <AttentionRow
          key={entry.item.itemKey}
          entry={entry}
          showReceiptDetail={props.duplicateKeys.has(entry.item.itemKey)}
          isCue={props.cueKey === entry.item.itemKey}
          isCompleting={props.completing.has(entry.item.itemKey)}
          isLeaving={props.leaving.has(entry.item.itemKey)}
          isEditingPhone={props.editPhoneKey === entry.item.itemKey}
          readOnly={props.readOnly}
          casePath={props.casePath}
          onToggle={props.onToggle}
          onOpenClient={props.onOpenClient}
          onPrefetchClient={props.onPrefetchClient}
          onCue={props.onCue}
          onStartEditPhone={props.onStartEditPhone}
          onCancelEditPhone={props.onCancelEditPhone}
          onPhoneSaved={props.onPhoneSaved}
          onNotify={props.onNotify}
        />
      ))}
    </ul>
  );
}

function MilestoneSections(props: {
  readonly entries: readonly QueueEntry[];
  readonly filter: AttentionSubFilter;
  readonly progress: UrgentProgress;
  readonly rowProps: Omit<RowListProps, 'list' | 'duplicateKeys'>;
}): JSX.Element {
  const [openGroups, setOpenGroups] = useState({
    urgent: true,
    next: true,
    contacted: true,
    done: false,
  });
  const grouped = groupQueueEntries(props.entries, props.filter);
  const duplicateKeys = duplicateReceiptKeys(props.entries);
  const showWin =
    grouped.urgent.length === 0 && (props.progress.isComplete || props.progress.total === 0);
  const toggle = (key: keyof typeof openGroups) => (): void => {
    setOpenGroups((g) => ({ ...g, [key]: !g[key] }));
  };
  return (
    <>
      <AttentionGroup
        title="Urgentes"
        description="Casos que requieren revisión o seguimiento prioritario."
        count={grouped.urgent.length}
        open={openGroups.urgent}
        isFirst
        onToggle={toggle('urgent')}
      >
        {showWin ? (
          <UrgentWinCard nextCount={grouped.next.length} />
        ) : (
          <AttentionRowList
            {...props.rowProps}
            duplicateKeys={duplicateKeys}
            list={grouped.urgent}
          />
        )}
      </AttentionGroup>
      <AttentionGroup
        title="Próximos 45 días"
        description="Pagos o renovaciones próximos que puedes preparar con anticipación."
        count={grouped.next.length}
        open={openGroups.next}
        onToggle={toggle('next')}
      >
        <AttentionRowList {...props.rowProps} duplicateKeys={duplicateKeys} list={grouped.next} />
      </AttentionGroup>
      <AttentionGroup
        title="Contactados"
        description="Clientes que ya contactaste mientras el pendiente sigue abierto. Márcalos como atendidos desde la ficha o espera la confirmación del reporte."
        count={grouped.contacted.length}
        open={openGroups.contacted}
        accent="blue"
        onToggle={toggle('contacted')}
      >
        <AttentionRowList
          {...props.rowProps}
          duplicateKeys={duplicateKeys}
          list={grouped.contacted}
        />
      </AttentionGroup>
      <AttentionGroup
        title="Atendidos"
        description="Casos que marcaste como atendidos desde la ficha. Pueden volver si requieren seguimiento."
        count={grouped.done.length}
        open={openGroups.done}
        onToggle={toggle('done')}
      >
        <AttentionRowList {...props.rowProps} duplicateKeys={duplicateKeys} list={grouped.done} />
      </AttentionGroup>
    </>
  );
}

function patchContactPhone(entries: QueueEntry[], payload: PhoneSavedPayload): QueueEntry[] {
  const waDigits = payload.waDigits !== '' ? payload.waDigits : null;
  return entries.map((row) =>
    row.item.contactId === payload.contactId
      ? { ...row, item: { ...row.item, phone: payload.phone, waDigits } }
      : row,
  );
}

function useAttentionQueueController(props: Props) {
  const [localEntries, setLocalEntries] = useState<QueueEntry[]>(() => toQueueEntries(props.queue));
  const entries = props.entries ?? localEntries;
  const setEntries = props.setEntries ?? setLocalEntries;
  const [cueKey, setCueKey] = useState<string | null>(null);
  const [editPhoneKey, setEditPhoneKey] = useState<string | null>(null);
  const [burstId, setBurstId] = useState(0);
  const toast = useUndoToast();
  const progress = computeUrgentProgress(entries);
  const { onUrgentCountChange } = props;

  useEffect(() => {
    onUrgentCountChange?.(progress.urgentPending);
  }, [onUrgentCountChange, progress.urgentPending]);

  const toggleFlow = useQueueToggle({
    entries,
    setEntries,
    onBurst: () => {
      setBurstId((n) => n + 1);
    },
    showToast: toast.show,
    clearCue: (itemKey) => {
      setCueKey((current) => (current === itemKey ? null : current));
    },
  });

  function handlePhoneSaved(payload: PhoneSavedPayload): void {
    setEntries((prev) => patchContactPhone(prev, payload));
    setEditPhoneKey(null);
    setCueKey(payload.itemKey);
    toast.show(`Guardado ${payload.phone} · WhatsApp listo`);
  }

  return {
    entries,
    cueKey,
    setCueKey,
    editPhoneKey,
    setEditPhoneKey,
    burstId,
    toast,
    progress,
    toggleFlow,
    handlePhoneSaved,
  };
}

type MatchingClients = { ids: Set<string> } | 'loading' | 'error';

function useMatchingClients(query: ListQuery, api: string): MatchingClients | null {
  const url = isFiltered(query)
    ? listHref({ ...query, attention: null }, { path: api }) + '&coincidencias=1'
    : null;
  const [result, setResult] = useState<{ url: string; value: MatchingClients }>();
  useEffect(() => {
    if (url === null) return;
    const controller = new AbortController();
    void fetch(url, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error('No se pudieron cargar los contactos.');
        const payload: unknown = await res.json();
        const { ids } = z.object({ ids: z.array(z.string()) }).parse(payload);
        setResult({ url, value: { ids: new Set(ids) } });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ url, value: 'error' });
      });
    return () => {
      controller.abort();
    };
  }, [url]);
  if (url === null) return null;
  return result?.url === url ? result.value : 'loading';
}

export function AttentionQueueView(props: Props): JSX.Element {
  const ctrl = useAttentionQueueController(props);
  const selection = useMatchingClients(props.query, props.api);
  const matches =
    selection === null
      ? ctrl.entries
      : ctrl.entries.filter(
          ({ item }) =>
            typeof selection === 'object' &&
            item.contactId !== null &&
            selection.ids.has(item.contactId),
        );
  return (
    <div className="relative flex-1 bg-white">
      <ConfettiCanvas burstId={ctrl.burstId} />
      {ctrl.entries.length === 0 ? (
        <EmptyQueueState
          hasAnyUpload={props.queue.freshness.hasAnyUpload}
          readOnly={props.readOnly}
          onOpenUpload={props.onOpenUpload}
        />
      ) : selection === 'loading' || selection === 'error' ? (
        <p role="status" className="px-5 py-8 text-center text-sm text-neutral-600">
          {selection === 'loading' ? 'Buscando clientes…' : 'No se pudieron aplicar los filtros.'}
        </p>
      ) : matches.length > 0 ? (
        <MilestoneSections
          entries={matches}
          filter="all"
          progress={ctrl.progress}
          rowProps={{
            cueKey: ctrl.cueKey,
            completing: ctrl.toggleFlow.completing,
            leaving: ctrl.toggleFlow.leaving,
            editPhoneKey: ctrl.editPhoneKey,
            readOnly: props.readOnly,
            casePath: props.casePath,
            onToggle: ctrl.toggleFlow.toggle,
            onOpenClient: props.onOpenClient,
            onPrefetchClient: props.onPrefetchClient,
            onCue: ctrl.setCueKey,
            onStartEditPhone: ctrl.setEditPhoneKey,
            onCancelEditPhone: () => {
              ctrl.setEditPhoneKey(null);
            },
            onPhoneSaved: ctrl.handlePhoneSaved,
            onNotify: ctrl.toast.show,
          }}
        />
      ) : (
        <p className="px-5 py-8 text-center text-sm text-neutral-600">
          No hay tareas que coincidan.
        </p>
      )}
      <UndoToast notice={ctrl.toast.notice} onUndo={ctrl.toast.runUndo} />
    </div>
  );
}
