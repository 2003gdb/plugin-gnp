'use client';
import { useState } from 'react';
import type { JSX } from 'react';
import type { ClientDetail, ClientRow } from '@/lib/crm/clients-data';
import type { Tab } from '@/lib/crm/list-query';
import { Avatar } from './avatar';
import { DetailsSkeleton } from './client-details';
import { ClientProfile } from './client-profile';
import { ContactEditing } from './contact-editing';
import { ClientHistory } from './client-history';
import { ClientFinances } from './finance/client-finances';
import { ContactPanels } from './contact-panels';
import { useModalDialog } from './drawer-focus';
import { contactPhone, formatPhone } from './format';
import { PortfolioDetails } from './portfolio/portfolio-details';
import { SaveIndicator, SaveStatusProvider } from './save-status';
import { WhatsAppTab } from './whatsapp/whatsapp-tab';

export type { Tab } from '@/lib/crm/list-query';
interface Props {
  summary: ClientRow;
  detail: ClientDetail | undefined;
  revision: number;
  error: string | undefined;
  initialTab: Tab;
  hasBotEngine: boolean;
  onClose: () => void;
  onChange: (patch: Partial<ClientDetail>) => void;
  onReload: () => void;
  /** The agent an admin is looking at ("ver como"). */
  viewAs?: string | undefined;
}
// WhatsApp shows for every agent: without it connected, the tab offers the assistant (owner, 2026-12-10).
const TABS = [
  ['datos', 'Perfil'],
  ['cotizacion', 'Cotización'],
  ['finanzas', 'Finanzas'],
  ['whatsapp', 'WhatsApp'],
] as const;

export function ClientDrawer(props: Props): JSX.Element {
  const [selectedTab, setTab] = useState<Tab>(props.initialTab);
  const [tab, label] = TABS.find(([id]) => id === selectedTab) ?? TABS[0];
  const dialog = useModalDialog();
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
        <Header
          summary={props.summary}
          onClose={props.onClose}
          detail={props.detail}
          error={props.error}
        />
        <DrawerTabs tabs={TABS} tab={tab} onPick={pick} />
        <div
          id="contact-panel"
          role="tabpanel"
          aria-label={label}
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
            />
          )}
        </div>
      </div>
    </dialog>
  );
}
function DrawerTabs({
  tabs,
  tab,
  onPick,
}: {
  tabs: readonly (typeof TABS)[number][];
  tab: Tab;
  onPick: (tab: Tab) => void;
}): JSX.Element {
  return (
    <div
      role="tablist"
      aria-label="Ficha del contacto"
      className="flex gap-4 overflow-x-auto border-b border-neutral-200 px-5"
    >
      {tabs.map(([id, label]) => (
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
function DrawerContent(props: Props & { detail: ClientDetail; tab: Tab }): JSX.Element {
  return (
    <SaveStatusProvider>
      {/* One indicator for every tab: a hidden copy would replay «Guardado» on each tab switch. */}
      <div className="mb-3 h-4">
        <SaveIndicator />
      </div>
      <ContactEditing
        detail={props.detail}
        viewAs={props.viewAs}
        onChange={props.onChange}
        onReload={props.onReload}
      >
        <ContactPanels
          active={props.tab}
          data={
            <ClientProfile detail={props.detail} viewAs={props.viewAs} onReload={props.onReload} />
          }
          quote={
            props.detail.portfolio === null ? null : (
              <PortfolioDetails
                portfolio={props.detail.portfolio}
                agentId={props.viewAs}
                onDone={props.onReload}
              />
            )
          }
          finance={
            <ClientFinances
              active={props.tab === 'finanzas'}
              policies={props.detail.portfolio?.policies ?? []}
              viewAs={props.viewAs}
            />
          }
          whatsapp={
            <WhatsAppTab
              hasBotEngine={props.hasBotEngine}
              links={props.detail.links}
              viewAs={props.viewAs}
            />
          }
        />
      </ContactEditing>
    </SaveStatusProvider>
  );
}
function Header({
  summary,
  onClose,
  detail,
  error,
}: Pick<Props, 'summary' | 'onClose' | 'detail' | 'error'>): JSX.Element {
  const rawPhone = contactPhone(summary);
  const phone = formatPhone(rawPhone);
  return (
    <header className="flex items-start gap-3 px-5 pt-5 pb-3">
      <Avatar name={summary.name} fallback={rawPhone ?? ''} size="lg" />
      <div className="min-w-0 flex-1">
        <h2 id="contact-title" className="break-words text-[19px] font-semibold">
          {summary.name === '' ? phone : summary.name}
        </h2>
        <p className="text-[13px] text-neutral-500">{phone} · Agenda comercial</p>
      </div>
      <ClientHistory
        changes={detail?.portfolio?.changes ?? []}
        loading={detail === undefined && error === undefined}
        error={error !== undefined}
      />
      <button
        type="button"
        aria-label="Cerrar ficha"
        className="press h-10 w-10 shrink-0 rounded-lg hover:bg-neutral-100"
        onClick={onClose}
      >
        ✕
      </button>
    </header>
  );
}
