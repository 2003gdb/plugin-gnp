'use client';

// Compact inline E.164 phone capture box (`+52` editable prefix + digits + OK) inside a Momento 2 row.
import { useState, type JSX, type SyntheticEvent } from 'react';
import {
  quickSavePhoneAction,
  type QuickSavePhoneCode,
} from '@/app/(app)/clientes/carrier-actions';

const PHONE_ERROR_TEXT: Readonly<Record<QuickSavePhoneCode, string>> = {
  duplicate_phone: 'Este teléfono ya está en otro contacto',
  missing_area_code: 'Incluye la lada (10 dígitos)',
  invalid_phone: 'Número no válido',
  error: 'No se pudo guardar el teléfono',
};

interface Props {
  readonly contactId: string;
  readonly onSaved: (phone: string, waDigits: string) => void;
  readonly onCancel: () => void;
  readonly onError: (message: string) => void;
}

async function submitQuickPhone(input: {
  readonly contactId: string;
  readonly prefix: string;
  readonly digits: string;
  readonly onSaved: (phone: string, waDigits: string) => void;
  readonly onError: (message: string) => void;
}): Promise<void> {
  const cleanDigits = input.digits.replace(/\D/g, '');
  if (cleanDigits.length < 7) {
    input.onError(PHONE_ERROR_TEXT.invalid_phone);
    return;
  }
  const trimmed = input.prefix.trim();
  const basePrefix = trimmed === '' ? '+52' : trimmed;
  const defaultCountryCode = basePrefix.startsWith('+') ? basePrefix : `+${basePrefix}`;
  try {
    const result = await quickSavePhoneAction({
      contactId: input.contactId,
      rawPhone: cleanDigits,
      defaultCountryCode,
    });
    if (result.ok) input.onSaved(result.phone, result.waDigits);
    else input.onError(PHONE_ERROR_TEXT[result.code]);
  } catch {
    input.onError(PHONE_ERROR_TEXT.error);
  }
}

export function InlinePhoneForm({ contactId, onSaved, onCancel, onError }: Props): JSX.Element {
  const [prefix, setPrefix] = useState('+52');
  const [digits, setDigits] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (saving) return;
    if (digits.trim() === '') {
      onCancel();
      return;
    }
    setSaving(true);
    try {
      await submitQuickPhone({ contactId, prefix, digits, onSaved, onError });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          onCancel();
        }
      }}
      className="inline-flex shrink-0 items-center gap-1 rounded-[7px] border border-neutral-300 bg-neutral-50 py-0.5 pr-0.5 pl-1.5"
    >
      <input
        type="text"
        aria-label="Código de país"
        value={prefix}
        disabled={saving}
        onChange={(event) => {
          setPrefix(event.target.value.slice(0, 5));
        }}
        className="w-9 border-0 bg-transparent text-xs font-semibold text-neutral-900 outline-none tabular-nums"
      />
      <input
        type="tel"
        aria-label="Número de teléfono"
        placeholder="10 dígitos"
        autoFocus
        disabled={saving}
        value={digits}
        onChange={(event) => {
          setDigits(event.target.value);
        }}
        className="w-24 border-0 border-l border-neutral-200 bg-transparent pl-1.5 text-xs text-neutral-900 outline-none tabular-nums placeholder:text-neutral-400"
      />
      <button
        type="submit"
        disabled={saving}
        className="press h-[22px] rounded-[5px] bg-neutral-900 px-2 text-[11px] font-medium text-white transition-[background-color,transform] duration-100 hover:bg-neutral-800 disabled:opacity-50"
      >
        {saving ? '…' : 'OK'}
      </button>
    </form>
  );
}
