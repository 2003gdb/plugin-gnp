'use client';
import { useEffect, useRef, useState } from 'react';
import type { JSX } from 'react';
import type { ClientDetail, ClientRow } from '@/lib/crm/clients-data';
import type { Tab } from '@/lib/crm/list-query';
import { Avatar } from './avatar';
import { DetailsSkeleton } from './client-details';
import { ClientProfile } from './client-profile';
import { ContactEditing } from './contact-editing';
import { ClientFinances } from './finance/client-finances';
import { ContactPanels } from './contact-panels';
import { activateDrawer } from './drawer-focus';
import { EmbeddedCases } from './embedded-case';
import { formatPhone } from './format';
import { HistoricalDetails, hasHistory } from './historical-details';
import { ClockIcon } from './icons';
import { PortfolioDetails } from './portfolio/portfolio-details';
import { MessageThread } from './message-thread';
import { SaveIndicator, SaveStatusProvider } from './save-status';

export type { Tab } from '@/lib/crm/list-query';
interface Props {
  summary: ClientRow;
  detail: ClientDetail | undefined;
  revision: number;
  error: string | undefined;
  initialTab: Tab;
  onClose: () => void;
  onChange: (patch: Partial<ClientDetail>) => void;
  onReload: () => void;
  /** The agent an admin is looking at ("ver como"): portfolio edits act for that agent. */
  viewAs?: string | undefined;
}
const TABS = [
  ['datos', 'Perfil'],
  ['cotizacion', 'Cotización'],
  ['finanzas', 'Finanzas'],
  ['conversacion', 'Conversación anterior'],
  ['expedientes', 'Expedientes'],
] as const;

function useDrawerDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    const previous = document.activeElement;
    return activateDrawer(element, () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    });
  }, []);
  return dialog;
}
export function ClientDrawer(props: Props): JSX.Element {
  const [tab, setTab] = useState<Tab>(props.initialTab);
  const dialog = useDrawerDialog();
  function pick(next: Tab): void {
    setTab(next);
    const url = new URL(window.location.href);
    if (next === 'datos') url.searchParams.delete('tab');
    else url.searchParams.set('tab', next);
    window.history.replaceState(window.history.state, '', url);
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="contact-title"
      aria-modal="true"
      onCancel={(event) => {
        event.preventDefault();
        props.onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) props.onClose();
      }}
      className="panel-in fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-none border-0 bg-white p-0 shadow-[-12px_0_40px_rgba(0,0,0,0.08)] backdrop:bg-neutral-900/15 sm:inset-y-2 sm:right-2 sm:h-[calc(100dvh-1rem)] sm:w-[min(720px,calc(100vw-2rem))] sm:rounded-xl sm:border sm:border-neutral-200/80"
    >
      <div className="flex h-full flex-col">
        <Header summary={props.summary} onClose={props.onClose} />
        <DrawerTabs tab={tab} onPick={pick} />
        <div
          id="contact-panel"
          role="tabpanel"
          aria-label={TABS.find(([id]) => id === tab)?.[1]}
          className="min-h-0 flex-1 overflow-y-auto px-5 py-5"
        >
          {props.error === undefined ? null : (
            <p role="alert" className="mb-3 text-sm text-red-700">
              {props.error}
            </p>
          )}
          {props.detail === undefined ? (
            <DetailsSkeleton />
          ) : (
            <DrawerContent
              key={`${props.detail.id}:${String(props.revision)}`}
              {...props}
              detail={props.detail}
              tab={tab}
              onPick={pick}
            />
          )}
        </div>
      </div>
    </dialog>
  );
}
function DrawerTabs({ tab, onPick }: { tab: Tab; onPick: (tab: Tab) => void }): JSX.Element {
  return (
    <div
      role="tablist"
      aria-label="Ficha del contacto"
      className="flex gap-4 overflow-x-auto border-b border-neutral-200 px-5"
    >
      {TABS.map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={tab === id}
          aria-controls="contact-panel"
          className={`shrink-0 border-b-2 py-3 text-[13px] ${tab === id ? 'border-neutral-900 font-medium' : 'border-transparent text-neutral-500'}`}
          onClick={() => {
            onPick(id);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
function DrawerContent(
  props: Props & { detail: ClientDetail; tab: Tab; onPick: (tab: Tab) => void },
): JSX.Element {
  const saved = (
    <div className="mb-3 h-4">
      <SaveIndicator />
    </div>
  );
  return (
    <SaveStatusProvider>
      <ContactEditing
        detail={props.detail}
        viewAs={props.viewAs}
        onChange={props.onChange}
        onReload={props.onReload}
      >
        <ContactPanels
          active={props.tab}
          data={
            <>
              {saved}
              <ClientProfile
                detail={props.detail}
                viewAs={props.viewAs}
                onReload={props.onReload}
              />
            </>
          }
          quote={
            <>
              {saved}
              <div className="space-y-2">
                {props.detail.portfolio === null ? null : (
                  <PortfolioDetails
                    portfolio={props.detail.portfolio}
                    agentId={props.viewAs}
                    onDone={props.onReload}
                  />
                )}
                {hasHistory(props.detail) ? <OldPortal detail={props.detail} /> : null}
              </div>
            </>
          }
          finance={
            <ClientFinances
              active={props.tab === 'finanzas'}
              policies={props.detail.portfolio?.policies ?? []}
              viewAs={props.viewAs}
            />
          }
          conversation={<PreviousConversation detail={props.detail} onPick={props.onPick} />}
          cases={<EmbeddedCases links={props.detail.links} viewAs={props.viewAs} />}
        />
      </ContactEditing>
    </SaveStatusProvider>
  );
}
function OldPortal({ detail }: { detail: ClientDetail }): JSX.Element {
  return (
    <details className="group rounded-lg border border-neutral-200/80">
      <summary className="flex cursor-pointer list-none items-center gap-2.5 px-3 py-2.5 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <span className="text-neutral-400">
          <ClockIcon />
        </span>
        Portal anterior
      </summary>
      <div className="px-3 pb-3">
        <HistoricalDetails detail={detail} />
      </div>
    </details>
  );
}
function PreviousConversation({
  detail,
  onPick,
}: {
  detail: ClientDetail;
  onPick: (tab: Tab) => void;
}): JSX.Element {
  return (
    <div className="space-y-4">
      <p className="text-sm text-neutral-500">
        Historial del portal anterior · solo lectura. Las respuestas y controles actuales se
        gestionan en el expediente elegido.
      </p>
      <button
        type="button"
        className="text-sm underline"
        onClick={() => {
          onPick('expedientes');
        }}
      >
        Elegir expediente para responder
      </button>
      <MessageThread messages={detail.messages} />
    </div>
  );
}

function Header({ summary, onClose }: Pick<Props, 'summary' | 'onClose'>): JSX.Element {
  return (
    <header className="flex items-start gap-3 px-5 pt-5 pb-3">
      <Avatar name={summary.name} fallback={summary.wa_id ?? ''} size="lg" />
      <div className="min-w-0 flex-1">
        <h2 id="contact-title" className="break-words text-[19px] font-semibold">
          {summary.name === '' ? formatPhone(summary.wa_id) : summary.name}
        </h2>
        <p className="text-[13px] text-neutral-500">
          {formatPhone(summary.wa_id)} · Agenda comercial
        </p>
      </div>
      <button
        type="button"
        aria-label="Cerrar ficha"
        className="press h-8 w-8 shrink-0 rounded-lg hover:bg-neutral-100"
        onClick={onClose}
      >
        ✕
      </button>
    </header>
  );
}
