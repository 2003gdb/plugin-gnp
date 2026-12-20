'use client';
import { useState } from 'react';
import type { JSX } from 'react';
import { createPortal } from 'react-dom';
import { toWhatsAppUrlDigits } from '@/lib/carrier-import/core/phone';
import type { ClientDetail, ClientRow } from '@/lib/crm/client-types';
import type { Tab } from '@/lib/crm/list-query';
import type { FollowupStatusPatch, QueueEntry } from './attention-v2/helpers';
import { Avatar } from './avatar';
import { DetailsSkeleton } from './client-details';
import { ClientProfile } from './client-profile';
import { ContactEditing } from './contact-editing';
import { ClientHistory } from './client-history';
import { ContactPanels } from './contact-panels';
import { useModalDialog } from './drawer-focus';
import { contactPhone, formatPhone } from './format';
import { MailIcon, WhatsAppIcon } from './icons';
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
function contactEmail(detail: ClientDetail | undefined): string | null {
  const trimmed = detail?.portfolio?.person.email?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}

const HEADER_LINK =
  'group inline-flex min-w-0 max-w-full items-center gap-1 rounded text-neutral-500 no-underline transition-colors hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-700';

function HeaderContactInfo({
  rawPhone,
  phone,
  email,
}: {
  rawPhone: string | null;
  phone: string;
  email: string | null;
}): JSX.Element {
  const waDigits = rawPhone === null ? '' : toWhatsAppUrlDigits(rawPhone);
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px] text-neutral-500">
      {waDigits === '' ? (
        <span className={rawPhone === null ? undefined : 'tabular-nums'}>{phone}</span>
      ) : (
        <a
          href={`https://wa.me/${waDigits}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Abrir conversación en WhatsApp con ${phone}`}
          title="Abrir conversación en WhatsApp"
          className={HEADER_LINK}
        >
          <span
            aria-hidden
            className="inline-flex shrink-0 items-center text-neutral-400 transition-colors group-hover:text-emerald-600 [&>svg]:size-3.5"
          >
            <WhatsAppIcon />
          </span>
          <span className="tabular-nums">{phone}</span>
        </a>
      )}
      {email === null ? null : (
        <>
          <span aria-hidden>·</span>
          <a
            href={`mailto:${email}`}
            aria-label={`Escribir correo a ${email}`}
            title="Escribir correo"
            className={HEADER_LINK}
          >
            <span
              aria-hidden
              className="inline-flex shrink-0 items-center text-neutral-400 transition-colors group-hover:text-neutral-800 [&>svg]:size-3.5"
            >
              <MailIcon />
            </span>
            <span className="truncate">{email}</span>
          </a>
        </>
      )}
    </p>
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
  const rawPhone = contactPhone(detail ?? summary);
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
        <HeaderContactInfo rawPhone={rawPhone} phone={phone} email={contactEmail(detail)} />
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
