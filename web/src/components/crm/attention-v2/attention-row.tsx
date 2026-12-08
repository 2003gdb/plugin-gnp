'use client';

import { AttentionInfo } from './attention-info';

// Single 44px Momento 2 row — strictly 4 elements: priority glyph + 40x40 hit-area checkbox,
// client name button (opens ClientDrawer), short tag pill, and compact right contact controls.
import type { JSX } from 'react';
import { buildWhatsAppUrl, type QueueEntry } from './helpers';
import { InlinePhoneForm } from './inline-phone-form';

export interface PhoneSavedPayload {
  readonly contactId: string;
  readonly phone: string;
  readonly waDigits: string;
  readonly itemKey: string;
}

export interface AttentionRowProps {
  readonly entry: QueueEntry;
  readonly isCue: boolean;
  readonly isCompleting: boolean;
  readonly isLeaving: boolean;
  readonly isEditingPhone: boolean;
  readonly readOnly: boolean;
  readonly casePath: string;
  readonly onToggle: (entry: QueueEntry) => void;
  readonly onOpenClient: (contactId: string, preferredTab?: 'datos' | 'whatsapp') => void;
  readonly onPrefetchClient: (contactId: string) => void;
  readonly onCue: (itemKey: string) => void;
  readonly onStartEditPhone: (itemKey: string) => void;
  readonly onCancelEditPhone: () => void;
  readonly onPhoneSaved: (payload: PhoneSavedPayload) => void;
  readonly onNotify: (message: string) => void;
}

const SOFT_BTN =
  'border-transparent bg-transparent text-neutral-500 group-hover/row:border-neutral-200 group-hover/row:bg-white group-hover/row:text-neutral-700';
const SOLID_BTN = 'border-neutral-200 bg-white text-neutral-700';
const BASE_BTN =
  'press inline-flex h-[27px] items-center gap-1 rounded-[6px] border px-2 text-xs font-medium transition-[border-color,background-color,color,transform] duration-120';
const WA_HOVER = 'hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800';
const CALL_HOVER = 'hover:border-neutral-300 hover:bg-neutral-50 hover:text-neutral-900';

function PhoneIcon(): JSX.Element {
  return (
    <svg
      width={12}
      height={12}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

function ToggleCheckbox(props: {
  readonly clientName: string;
  readonly checked: boolean;
  readonly isCue: boolean;
  readonly canToggle: boolean;
  readonly onClick: () => void;
}): JSX.Element {
  const ringClass = props.checked
    ? 'border-emerald-500 bg-emerald-500'
    : props.isCue
      ? 'border-emerald-500 bg-white shadow-[0_0_0_4px_rgba(16,185,129,0.22)]'
      : 'border-neutral-300 bg-white hover:border-neutral-500';
  return (
    <button
      type="button"
      disabled={!props.canToggle}
      aria-pressed={props.checked}
      aria-label={
        props.checked
          ? `Devolver ${props.clientName} a pendientes`
          : `Marcar ${props.clientName} como contactado`
      }
      title={props.checked ? 'Devolver a pendientes' : 'Marcar como contactado'}
      onClick={props.onClick}
      className={`relative inline-flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-full border-[1.5px] transition-[border-color,background-color,box-shadow,transform] duration-150 after:absolute after:-inset-2.5 after:content-[''] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${ringClass}`}
    >
      <svg
        viewBox="0 0 12 12"
        aria-hidden
        className={`h-2.5 w-2.5 fill-none stroke-white stroke-[2.5] [stroke-linecap:round] [stroke-linejoin:round] transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.2,0,0,1)] ${
          props.checked ? 'scale-100 opacity-100' : 'scale-30 opacity-0'
        }`}
      >
        <path d="M2.2 6.4L4.8 9L9.8 3.2" />
      </svg>
    </button>
  );
}

function PriorityGlyph({ entry }: { readonly entry: QueueEntry }): JSX.Element {
  const toneClass = entry.done
    ? 'bg-emerald-50 text-emerald-600'
    : entry.origin === 'urgent'
      ? 'bg-red-50 text-red-600'
      : 'bg-amber-50 text-amber-600';
  const symbol = entry.done ? '✓' : entry.origin === 'urgent' ? '!' : '•';
  return (
    <span
      aria-hidden
      className={`inline-flex h-[15px] w-[15px] shrink-0 items-center justify-center rounded-[3.5px] text-[10.5px] font-bold ${toneClass}`}
    >
      {symbol}
    </span>
  );
}

function ClientNameCell(props: {
  readonly entry: QueueEntry;
  readonly struck: boolean;
  readonly casePath: string;
  readonly onOpenClient: (contactId: string, preferredTab?: 'datos' | 'whatsapp') => void;
  readonly onPrefetchClient: (contactId: string) => void;
}): JSX.Element {
  const { item } = props.entry;
  const baseClass = `min-w-0 flex-1 truncate py-1 text-left text-[13.5px] font-medium tracking-[-0.006em] ${
    props.struck
      ? 'text-neutral-400 line-through'
      : 'text-neutral-900 hover:text-black hover:underline hover:decoration-neutral-300 hover:underline-offset-[3px]'
  }`;
  if (item.contactId !== null) {
    const contactId = item.contactId;
    return (
      <button
        type="button"
        onClick={() => {
          props.onOpenClient(contactId, 'datos');
        }}
        onPointerEnter={() => {
          props.onPrefetchClient(contactId);
        }}
        className={`${baseClass} cursor-pointer border-0 bg-transparent`}
      >
        {item.clientName}
      </button>
    );
  }
  if (item.conversationId !== undefined) {
    return (
      <a
        href={`${props.casePath}/${encodeURIComponent(item.conversationId)}`}
        className={baseClass}
      >
        {item.clientName}
      </a>
    );
  }
  return <span className={baseClass}>{item.clientName}</span>;
}

function CallLink(props: {
  readonly phone: string;
  readonly clientName: string;
  readonly onCue: () => void;
}): JSX.Element {
  return (
    <a
      href={`tel:${props.phone}`}
      title="Llamar"
      aria-label={`Llamar a ${props.clientName}`}
      onClick={props.onCue}
      className={`${BASE_BTN} ${SOFT_BTN} ${CALL_HOVER}`}
    >
      <PhoneIcon />
    </a>
  );
}

function BotContactActions(props: {
  readonly entry: QueueEntry;
  readonly casePath: string;
  readonly onOpenClient: (contactId: string, preferredTab?: 'datos' | 'whatsapp') => void;
  readonly onCue: () => void;
}): JSX.Element {
  const { item } = props.entry;
  const contactId = item.contactId;
  return (
    <div className="inline-flex shrink-0 items-center gap-1">
      {contactId !== null ? (
        <button
          type="button"
          onClick={() => {
            props.onCue();
            props.onOpenClient(contactId, 'whatsapp');
          }}
          className={`${BASE_BTN} ${SOLID_BTN} ${WA_HOVER}`}
        >
          WhatsApp
        </button>
      ) : item.conversationId !== undefined ? (
        <a
          href={`${props.casePath}/${encodeURIComponent(item.conversationId)}`}
          onClick={props.onCue}
          className={`${BASE_BTN} ${SOLID_BTN} ${WA_HOVER}`}
        >
          WhatsApp
        </a>
      ) : null}
      {item.phone !== null ? (
        <CallLink phone={item.phone} clientName={item.clientName} onCue={props.onCue} />
      ) : null}
    </div>
  );
}

function DirectContactActions(props: {
  readonly entry: QueueEntry;
  readonly readOnly: boolean;
  readonly onCue: () => void;
  readonly onStartEditPhone: () => void;
}): JSX.Element {
  const { item } = props.entry;
  const toneBtn = props.entry.origin === 'next' ? SOFT_BTN : SOLID_BTN;
  if (item.phone !== null) {
    const waUrl = buildWhatsAppUrl(item);
    return (
      <div className="inline-flex shrink-0 items-center gap-1">
        {waUrl !== null ? (
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={props.onCue}
            className={`${BASE_BTN} ${toneBtn} ${WA_HOVER}`}
          >
            WhatsApp
          </a>
        ) : null}
        <CallLink phone={item.phone} clientName={item.clientName} onCue={props.onCue} />
      </div>
    );
  }
  return (
    <div className="inline-flex shrink-0 items-center gap-1">
      <button
        type="button"
        disabled={props.readOnly || item.contactId === null}
        onClick={props.onStartEditPhone}
        className={`${BASE_BTN} ${toneBtn} ${WA_HOVER} disabled:cursor-not-allowed disabled:opacity-40`}
      >
        + Tel
      </button>
    </div>
  );
}

function ContactActions(props: AttentionRowProps): JSX.Element | null {
  const { entry } = props;
  const { item } = entry;
  if (entry.done) return null;
  const pulseCue = (): void => {
    props.onCue(item.itemKey);
  };
  if (props.isEditingPhone && item.contactId !== null) {
    const contactId = item.contactId;
    return (
      <InlinePhoneForm
        contactId={contactId}
        onSaved={(phone, waDigits) => {
          props.onPhoneSaved({ contactId, phone, waDigits, itemKey: item.itemKey });
        }}
        onCancel={props.onCancelEditPhone}
        onError={props.onNotify}
      />
    );
  }
  if (item.category === 'bot') {
    return (
      <BotContactActions
        entry={entry}
        casePath={props.casePath}
        onOpenClient={props.onOpenClient}
        onCue={pulseCue}
      />
    );
  }
  return (
    <DirectContactActions
      entry={entry}
      readOnly={props.readOnly}
      onCue={pulseCue}
      onStartEditPhone={() => {
        props.onStartEditPhone(item.itemKey);
      }}
    />
  );
}

const STATUS_INFO: Record<QueueEntry['item']['category'], string> = {
  rechazo: 'La aseguradora reportó un cobro domiciliado rechazado.',
  cancelacion: 'La aseguradora reportó una cancelación o una póliza no renovable.',
  renovacion: 'La etiqueta indica cuándo vence o cuánto lleva vencida la póliza.',
  cobranza: 'El agente debe dar seguimiento a este recibo. La etiqueta indica su plazo.',
  bot: 'La conversación de WhatsApp requiere atención del agente.',
};

function statusInfo(entry: QueueEntry): string {
  if (entry.done) return 'Marcaste este caso como atendido. Puede volver si requiere seguimiento.';
  if (entry.item.category !== 'bot') return STATUS_INFO[entry.item.category];
  switch (entry.item.shortTag) {
    case 'Te busca':
      return 'El cliente necesita hablar con un agente.';
    case 'Por cotizar':
      return 'El bot terminó la captura. El agente puede preparar la cotización.';
    case 'Bot en pausa':
      return 'El bot está en pausa. Revisa si el cliente necesita respuesta.';
    default:
      return STATUS_INFO.bot;
  }
}

function tagDotClass(entry: QueueEntry): string {
  if (entry.done) return 'bg-emerald-500';
  return entry.item.tone === 'red' ? 'bg-red-500' : 'bg-amber-500';
}

export function AttentionRow(props: AttentionRowProps): JSX.Element {
  const { entry, isCue, isCompleting, isLeaving, readOnly } = props;
  const checked = entry.done || isCompleting;
  const canToggle = !readOnly && entry.item.contactId !== null && !isCompleting;

  return (
    <li
      className={`group/row flex h-11 items-center gap-2.5 border-b border-neutral-100 bg-white px-5 transition-[background-color,opacity,transform] duration-200 ease-[var(--ease-fluid)] last:border-b-0 hover:bg-neutral-50 ${
        isLeaving ? '-translate-y-1 opacity-0' : 'translate-y-0 opacity-100'
      }`}
    >
      <PriorityGlyph entry={entry} />
      <ToggleCheckbox
        clientName={entry.item.clientName}
        checked={checked}
        isCue={isCue}
        canToggle={canToggle}
        onClick={() => {
          if (canToggle) props.onToggle(entry);
        }}
      />
      <ClientNameCell
        entry={entry}
        struck={checked}
        casePath={props.casePath}
        onOpenClient={props.onOpenClient}
        onPrefetchClient={props.onPrefetchClient}
      />
      <AttentionInfo label={entry.done ? 'Atendido' : entry.item.shortTag} text={statusInfo(entry)}>
        <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-neutral-100 py-0.5 pr-2 pl-1.5 text-[11.5px] font-medium text-neutral-600 tabular-nums">
          <span aria-hidden className={`h-[5.5px] w-[5.5px] rounded-full ${tagDotClass(entry)}`} />
          {entry.done ? 'Atendido' : entry.item.shortTag}
        </span>
      </AttentionInfo>
      <ContactActions {...props} />
    </li>
  );
}
