'use client';

// Client panel: slides in from the right over the table and leaves the same way. It opens in the same
// frame as the click with what the row already knows; the rest fills in when the detail arrives
// (usually prefetched on hover). Closes with ✕, Esc or a click on the dimmed table.
import { useEffect, useState } from 'react';
import type { JSX } from 'react';
import { updateContactField } from '@/app/actions/crm';
import { Switch } from '@/components/ui';
import type { ClientDetail, ClientRow } from '@/lib/crm/clients-data';
import { Avatar } from './avatar';
import { ClientDetails, DetailsSkeleton } from './client-details';
import { formatPhone } from './format';
import { MessageThread } from './message-thread';
import { ReplyBox } from './reply-box';
import { SaveIndicator, SaveStatusProvider, useSave } from './save-status';
import { useAutosave } from './use-autosave';

export type Tab = 'datos' | 'conversacion';

interface Props {
  summary: ClientRow;
  detail: ClientDetail | undefined;
  error: string | undefined;
  initialTab: Tab;
  onClose: () => void;
  /** An edit was made: keep the table row and the cached detail in step. */
  onChange: (patch: Partial<ClientDetail>) => void;
  /** A message was sent: load the conversation again. */
  onReload: () => void;
}

export function ClientDrawer(props: Props): JSX.Element {
  const [tab, setTab] = useState<Tab>(props.initialTab);
  const { onClose } = props;

  useEffect(() => {
    function onKey(e: KeyboardEvent): void {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  function pick(next: Tab): void {
    setTab(next);
    const url = new URL(window.location.href);
    if (next === 'datos') url.searchParams.delete('tab');
    else url.searchParams.set('tab', next);
    window.history.replaceState(window.history.state, '', url);
  }

  const { detail } = props;
  return (
    <SaveStatusProvider>
      <div className="fixed inset-0 z-40">
        <div aria-hidden onClick={onClose} className="scrim-in absolute inset-0 bg-neutral-900/15" />
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Ficha del cliente"
          className="panel-in absolute inset-y-0 right-0 flex w-full flex-col bg-white shadow-[-12px_0_40px_rgba(0,0,0,0.08)] sm:inset-y-2 sm:right-2 sm:w-[440px] sm:rounded-xl sm:border sm:border-neutral-200/80"
        >
          <Header summary={props.summary} onClose={onClose} onChange={props.onChange} />
          <Tabs tab={tab} count={detail?.messages.length} onPick={pick} />
          {props.error !== undefined && detail === undefined ? (
            <p role="alert" className="px-5 py-6 text-[13px] text-red-600">
              {props.error}
            </p>
          ) : tab === 'datos' ? (
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
              {detail === undefined ? (
                <DetailsSkeleton />
              ) : (
                <ClientDetails key={detail.id} detail={detail} onChange={props.onChange} />
              )}
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              {detail === undefined ? (
                <div className="flex-1 px-5 py-5">
                  <DetailsSkeleton />
                </div>
              ) : (
                <>
                  <BotPauseBar
                    key={detail.id}
                    contactId={detail.id}
                    initial={detail.bot_paused}
                    onChange={(paused) => {
                      props.onChange({ bot_paused: paused });
                    }}
                  />
                  <MessageThread messages={detail.messages} />
                </>
              )}
              <ReplyBox contactId={props.summary.id} onSent={props.onReload} />
            </div>
          )}
        </aside>
      </div>
    </SaveStatusProvider>
  );
}

function Header({
  summary,
  onClose,
  onChange,
}: {
  summary: ClientRow;
  onClose: () => void;
  onChange: (patch: Partial<ClientDetail>) => void;
}): JSX.Element {
  const [name, setName] = useState(summary.name);
  const autosave = useAutosave(async (value: string) => {
    const result = await updateContactField(summary.id, { field: 'name', value });
    if (result.ok) onChange({ name: value.trim() });
    return result;
  });
  const phone = formatPhone(summary.wa_id);
  return (
    <header className="flex items-start gap-3 px-5 pt-5 pb-3">
      <Avatar name={name} fallback={summary.wa_id} size="lg" />
      <div className="min-w-0 flex-1">
        <input
          aria-label="Nombre"
          value={name}
          placeholder={phone}
          maxLength={80}
          onChange={(e) => {
            setName(e.target.value);
            autosave.schedule(e.target.value);
          }}
          onBlur={autosave.flush}
          className="-ml-1.5 w-full rounded-md bg-transparent px-1.5 py-0.5 text-[19px] font-semibold tracking-[-0.018em] outline-none placeholder:text-neutral-400 hover:bg-neutral-100/80 focus:bg-white focus:ring-1 focus:ring-neutral-300"
        />
        <div className="flex h-5 items-center gap-3">
          <p className="text-[13px] text-neutral-500">{phone}</p>
          <SaveIndicator />
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Cerrar"
        className="press -mr-1.5 grid h-8 w-8 place-items-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
        </svg>
      </button>
    </header>
  );
}

function Tabs({
  tab,
  count,
  onPick,
}: {
  tab: Tab;
  count: number | undefined;
  onPick: (tab: Tab) => void;
}): JSX.Element {
  const items: { id: Tab; label: string }[] = [
    { id: 'datos', label: 'Datos' },
    {
      id: 'conversacion',
      label: count !== undefined && count > 0 ? `Conversación · ${String(count)}` : 'Conversación',
    },
  ];
  return (
    <div role="tablist" className="flex gap-5 border-b border-neutral-200/80 px-5">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={tab === item.id}
          onClick={() => {
            onPick(item.id);
          }}
          className={`-mb-px border-b-2 py-2.5 text-[13px] font-medium transition-colors ${
            tab === item.id
              ? 'border-neutral-900 text-neutral-900'
              : 'border-transparent text-neutral-500 hover:text-neutral-800'
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

/** Top of the conversation: whether the assistant answers this client. Saves at once. */
function BotPauseBar({
  contactId,
  initial,
  onChange,
}: {
  contactId: string;
  initial: boolean;
  onChange: (paused: boolean) => void;
}): JSX.Element {
  const [paused, setPaused] = useState(initial);
  const save = useSave();
  return (
    <div
      className={`flex items-center gap-2.5 border-b px-5 py-2 transition-colors ${
        paused ? 'border-amber-100 bg-amber-50/60' : 'border-neutral-100'
      }`}
    >
      <Switch
        size="sm"
        checked={!paused}
        label="El asistente responde a este cliente"
        onChange={(on) => {
          setPaused(!on);
          onChange(!on);
          void save(async () => {
            const result = await updateContactField(contactId, { field: 'botPaused', value: !on });
            if (!result.ok) {
              setPaused(on);
              onChange(on);
            }
            return result;
          });
        }}
      />
      <span className={`text-[13px] ${paused ? 'font-medium text-amber-800' : 'text-neutral-600'}`}>
        {paused ? 'Asistente en pausa: tú respondes a este cliente' : 'El asistente responde a este cliente'}
      </span>
    </div>
  );
}
