'use client';

// Right-side contact controls for one Momento 2 row (WhatsApp, Call, or inline phone capture).
import { selectWhatsAppTemplate, type WhatsAppTemplate } from '@/lib/whatsapp/message-template';
import type { JSX } from 'react';
import { buildWhatsAppUrl, type QueueEntry } from './helpers';
import { InlinePhoneForm } from './inline-phone-form';

export interface PhoneSavedPayload {
  readonly contactId: string;
  readonly phone: string;
  readonly waDigits: string;
  readonly itemKey: string;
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

export function RowContactActions(props: {
  readonly entry: QueueEntry;
  readonly isEditingPhone: boolean;
  readonly readOnly: boolean;
  readonly casePath: string;
  readonly whatsappTemplates?: readonly WhatsAppTemplate[] | undefined;
  readonly onOpenClient: (contactId: string, preferredTab?: 'datos' | 'whatsapp') => void;
  readonly onCue: (itemKey: string) => void;
  readonly onStartEditPhone: (itemKey: string) => void;
  readonly onCancelEditPhone: () => void;
  readonly onPhoneSaved: (payload: PhoneSavedPayload) => void;
  readonly onNotify: (message: string) => void;
}): JSX.Element | null {
  const { entry } = props;
  const { item } = entry;
  if (entry.status === 'atendido') return null;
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
  const toneBtn = entry.status === 'contactado' || entry.origin === 'next' ? SOFT_BTN : SOLID_BTN;
  if (item.category === 'bot') {
    const contactId = item.contactId;
    return (
      <div className="inline-flex shrink-0 items-center gap-1">
        {contactId !== null ? (
          <button
            type="button"
            onClick={() => {
              pulseCue();
              props.onOpenClient(contactId, 'whatsapp');
            }}
            className={`${BASE_BTN} ${toneBtn} ${WA_HOVER}`}
          >
            WhatsApp
          </button>
        ) : item.conversationId !== undefined ? (
          <a
            href={`${props.casePath}/${encodeURIComponent(item.conversationId)}`}
            onClick={pulseCue}
            className={`${BASE_BTN} ${toneBtn} ${WA_HOVER}`}
          >
            WhatsApp
          </a>
        ) : null}
        {item.phone !== null ? (
          <CallLink phone={item.phone} clientName={item.clientName} onCue={pulseCue} />
        ) : null}
      </div>
    );
  }
  if (item.phone !== null) {
    const waUrl = buildWhatsAppUrl(item, selectWhatsAppTemplate(props.whatsappTemplates ?? [], item.category));
    return (
      <div className="inline-flex shrink-0 items-center gap-1">
        {waUrl !== null ? (
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={pulseCue}
            className={`${BASE_BTN} ${toneBtn} ${WA_HOVER}`}
          >
            WhatsApp
          </a>
        ) : null}
        <CallLink phone={item.phone} clientName={item.clientName} onCue={pulseCue} />
      </div>
    );
  }
  return (
    <div className="inline-flex shrink-0 items-center gap-1">
      <button
        type="button"
        disabled={props.readOnly || item.contactId === null}
        onClick={() => {
          props.onStartEditPhone(item.itemKey);
        }}
        className={`${BASE_BTN} ${toneBtn} ${WA_HOVER} disabled:cursor-not-allowed disabled:opacity-40`}
      >
        + Tel
      </button>
    </div>
  );
}
