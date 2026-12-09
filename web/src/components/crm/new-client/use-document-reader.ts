'use client';

// Reads the INE and the policy on this device, one file at a time. The text stays in memory only while
// the dialog is open; files are never kept, uploaded or logged.
import { useEffect, useRef, useState } from 'react';
import { readFileText, releaseOcr, type TextResult } from '@/lib/crm/document-extraction/ocr';

export type Slot = 'ine' | 'poliza';

export interface SlotState {
  readonly status: 'vacio' | 'leyendo' | 'listo' | 'error';
  /** 0..1 while reading. */
  readonly progress: number;
  readonly message: string;
}

const MAX_BYTES = 20 * 1024 * 1024;
const EMPTY: SlotState = { status: 'vacio', progress: 0, message: '' };

const FILE_ERROR: Record<Extract<TextResult, { ok: false }>['error'] | 'grande', string> = {
  'pdf-sin-texto': 'Este PDF es una imagen escaneada. Sube una foto.',
  tipo: 'Sube una foto o un PDF.',
  lectura: 'No se pudo leer. Prueba con otra foto.',
  grande: 'El archivo pesa más de 20 MB.',
};

type OnText = (slot: Slot, text: string) => number;

function done(found: number, failed: string | undefined): SlotState {
  if (found > 0)
    return {
      status: 'listo',
      progress: 1,
      message: `${String(found)} ${found === 1 ? 'dato leído' : 'datos leídos'}${failed === undefined ? '' : `. ${failed}`}`,
    };
  return {
    status: 'error',
    progress: 0,
    message: failed ?? 'No encontramos datos. Usa una foto completa y nítida, o llena a mano.',
  };
}

/**
 * The slot's texts with the latest upload first: the readers take the first match, so a new INE wins
 * over the one it replaces. Earlier uploads stay (the back of the INE is often a separate photo).
 */
export function newestFirst(kept: readonly string[], latest: readonly string[]): string[] {
  return [...latest, ...kept];
}

export interface DocumentReader {
  readonly slots: Readonly<Record<Slot, SlotState>>;
  readonly busy: boolean;
  /** Queues the files: one OCR worker, one reading at a time. */
  readonly read: (slot: Slot, files: readonly File[]) => void;
}

export function useDocumentReader(onText: OnText): DocumentReader {
  const [slots, setSlots] = useState<Record<Slot, SlotState>>({ ine: EMPTY, poliza: EMPTY });
  const texts = useRef<Record<Slot, string[]>>({ ine: [], poliza: [] });
  const queue = useRef<Promise<void>>(Promise.resolve());
  const alive = useRef(true);
  const handler = useRef(onText);
  useEffect(() => {
    handler.current = onText;
  });
  useEffect(() => {
    alive.current = true;
    const kept = texts.current;
    return () => {
      alive.current = false;
      kept.ine = [];
      kept.poliza = [];
      void releaseOcr();
    };
  }, []);

  function update(slot: Slot, next: SlotState): void {
    if (alive.current) setSlots((current) => ({ ...current, [slot]: next }));
  }

  async function readAll(slot: Slot, files: readonly File[]): Promise<void> {
    let failed: string | undefined;
    const latest: string[] = [];
    for (const [i, file] of files.entries()) {
      const progress = (share: number): void => {
        update(slot, { status: 'leyendo', progress: (i + share) / files.length, message: '' });
      };
      progress(0);
      const result: TextResult | { ok: false; error: 'grande' } =
        file.size > MAX_BYTES ? { ok: false, error: 'grande' } : await readFileText(file, progress);
      if (!alive.current) return;
      if (result.ok) latest.push(result.text);
      else failed = FILE_ERROR[result.error];
    }
    const all = newestFirst(texts.current[slot], latest);
    texts.current[slot] = all;
    update(slot, done(all.length === 0 ? 0 : handler.current(slot, all.join('\n')), failed));
  }

  return {
    slots,
    busy: slots.ine.status === 'leyendo' || slots.poliza.status === 'leyendo',
    read: (slot, files) => {
      if (files.length === 0) return;
      update(slot, { status: 'leyendo', progress: 0, message: '' });
      queue.current = queue.current.then(() => readAll(slot, files));
    },
  };
}
