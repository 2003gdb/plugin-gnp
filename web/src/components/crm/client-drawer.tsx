'use client';
import { useState } from 'react';
import type { JSX } from 'react';
import { createPortal } from 'react-dom';
import type { ClientDetail, ClientRow } from '@/lib/crm/client-types';
import type { Tab } from '@/lib/crm/list-query';
import type { FollowupStatusPatch, QueueEntry } from './attention-v2/helpers';
import { Avatar } from './avatar';
import { DetailsSkeleton } from './client-details';
import { ClientProfile } from './client-profile';
import { ContactEditing } from './contact-editing';
import { ContactGender } from './contact-gender';
import { ClientHistory } from './client-history';
import { ContactPanels } from './contact-panels';
import { useModalDialog } from './drawer-focus';
import { contactPhone, formatPhone } from './format';
import { PortfolioDetails } from './portfolio/portfolio-details';
import { UnlinkedFollowupsSection } from './portfolio/unlinked-followups';
import { partitionClientFollowups } from './portfolio/policy-followups';
import { SaveError, SaveIndicator, SaveStatusProvider } from './save-status';
import { WhatsAppTab } from './whatsapp/whatsapp-tab';

export type { Tab } from '@/lib/crm/list-query';
interface Props {
  summary: ClientRow;
  detail: ClientDetail | undefined;
  revision: number;
  error: string | undefined;
  initialTab: Tab;
  policyTarget?: { id: string | null; number: string | null; cancellation: boolean } | undefined;
  hasBotEngine: boolean;
  queueEntries?: readonly QueueEntry[] | undefined;
  onFollowupChange?: ((patch: FollowupStatusPatch) => void) | undefined;
  onClose: () => void;
  onChange: (patch: Partial<ClientDetail>) => void;
  onReload: () => void;
  /** The agent an admin is looking at ("ver como"). */
  viewAs?: string | undefined;
}
// WhatsApp shows for every agent: without it connected, the tab offers the assistant (owner, 2026-12-10).
const TABS = [
  ['datos', 'Perfil'],
  ['cotizacion', 'Pólizas'],
  ['whatsapp', 'WhatsApp'],
] as const;

export function ClientDrawer(props: Props): JSX.Element {
  const { summary, onClose, detail, error } = props;
  const [selectedTab, setTab] = useState<Tab>(props.initialTab);
  const [saveStatusTarget, setSaveStatusTarget] = useState<HTMLSpanElement | null>(null);
  const [tab, label] = TABS.find(([id]) => id === selectedTab) ?? TABS[0];
  const dialog = useModalDialog();
  function pick(next: Tab): void {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', next);
    window.history.replaceState(window.history.state, '', url);
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="contact-title"
      aria-modal="true"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="panel-in fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-none border-0 bg-white p-0 shadow-[-12px_0_40px_rgba(0,0,0,0.08)] backdrop:bg-neutral-900/15 sm:inset-y-2 sm:right-2 sm:h-[calc(100dvh-1rem)] sm:w-[min(720px,calc(100vw-2rem))] sm:rounded-xl sm:border sm:border-neutral-200/80"
    >
      <div className="flex h-full flex-col">
        <Header {...{ summary, onClose, detail, error }} saveStatusRef={setSaveStatusTarget} />
        <DrawerTabs tabs={TABS} tab={tab} onPick={pick} />
        <div
          id="contact-panel"
          role="tabpanel"
          aria-label={label}
          className="min-h-0 flex-1 overflow-y-auto px-5 py-5"
        >
          {error === undefined ? null : (
            <p role="alert" className="mb-3 text-sm text-red-700">
              {error}
            </p>
          )}
          {detail === undefined ? (
            <DetailsSkeleton />
          ) : (
            <DrawerContent
              key={`${detail.id}:${String(props.revision)}`}
              {...props}
              detail={detail}
              tab={tab}
              onPickTab={pick}
              saveStatusTarget={saveStatusTarget}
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
function DrawerContent(
  props: Props & {
    detail: ClientDetail;
    tab: Tab;
    onPickTab: (tab: Tab) => void;
    saveStatusTarget: HTMLSpanElement | null;
  },
): JSX.Element {
  const noop = (): void => undefined;
  const onFollowupChange = props.onFollowupChange ?? noop;
  const openWhatsApp = (): void => {
    props.onPickTab('whatsapp');
  };
  return (
    <SaveStatusProvider>
      <SaveError />
      <ContactEditing
        detail={props.detail}
        viewAs={props.viewAs}
        onChange={props.onChange}
        onReload={props.onReload}
      >
        {props.saveStatusTarget === null
          ? null
          : createPortal(
              <>
                {props.detail.portfolio === null ? null : (
                  <ContactGender person={props.detail.portfolio.person} viewAs={props.viewAs} />
                )}
                <SaveIndicator />
              </>,
              props.saveStatusTarget,
            )}
        <ContactPanels
          active={props.tab}
          data={
            <ClientProfile detail={props.detail} viewAs={props.viewAs} onReload={props.onReload} />
          }
          quote={
            props.detail.portfolio === null ? (
              <UnlinkedFollowupsSection
                entries={
                  partitionClientFollowups(props.queueEntries ?? [], props.detail.id, []).unlinked
                }
                contactId={props.detail.id}
                agentId={props.viewAs}
                onFollowupChange={onFollowupChange}
                onOpenWhatsApp={openWhatsApp}
              />
            ) : (
              <PortfolioDetails
                policyTarget={props.policyTarget}
                portfolio={props.detail.portfolio}
                queueEntries={props.queueEntries}
                agentId={props.viewAs}
                onDone={props.onReload}
                onFollowupChange={onFollowupChange}
                onOpenWhatsApp={openWhatsApp}
              />
            )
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
  saveStatusRef,
}: Pick<Props, 'summary' | 'onClose' | 'detail' | 'error'> & {
  saveStatusRef: (element: HTMLSpanElement | null) => void;
}): JSX.Element {
  const rawPhone = contactPhone(summary);
  const phone = formatPhone(rawPhone);
  return (
    <header className="flex items-start gap-3 px-5 pt-5 pb-3">
      <Avatar name={summary.name} fallback={rawPhone ?? ''} size="lg" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h2 id="contact-title" className="inline break-words text-[19px] font-semibold">
            {summary.name === '' ? phone : summary.name}
          </h2>
          <span ref={saveStatusRef} className="inline-flex flex-wrap items-center" />
        </div>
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
