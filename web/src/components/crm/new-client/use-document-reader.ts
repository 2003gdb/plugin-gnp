'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  isAllowedDocumentMime,
  MAX_DOCUMENT_BYTES,
  MAX_DOCUMENTS_PER_SAVE,
  type DocumentKind,
} from '@/lib/crm/client-documents';
import { ineRejection, ineSides, type IneSide } from '@/lib/crm/document-extraction/ine-side';
import { readFileText, releaseOcr, type TextResult } from '@/lib/crm/document-extraction/ocr';
import type { StoredFileRecord } from './intake-draft-store';

export type Slot = DocumentKind;

export interface SelectedDocument {
  readonly id: string;
  readonly slot: Slot;
  readonly file: File;
  /** Only for the INE: the sides this file shows. */
  readonly sides?: readonly IneSide[];
}

export interface SlotState {
  readonly status: 'vacio' | 'leyendo' | 'listo' | 'error';
  readonly progress: number;
  readonly message: string;
}

const EMPTY: SlotState = { status: 'vacio', progress: 0, message: '' };
const INITIAL: Record<Slot, SlotState> = {
  ine: EMPTY,
  poliza: EMPTY,
  tarjeta: EMPTY,
  factura: EMPTY,
  domicilio: EMPTY,
};
const ALL_SLOTS: readonly Slot[] = ['ine', 'poliza', 'tarjeta', 'factura', 'domicilio'];

const READ_ERROR: Record<Extract<TextResult, { ok: false }>['error'], string> = {
  'pdf-sin-texto': 'PDF escaneado. Puedes capturar los datos a mano.',
  tipo: 'Puedes capturar los datos a mano.',
  lectura: 'No se pudo leer. Puedes capturar los datos a mano.',
};

/** One text per way the slot's files were read, each joining all its files (see passTexts). */
type OnText = (slot: Slot, texts: readonly string[]) => number;

/**
 * The slot's files joined once per reading: the main texts, then the photos' second readings when
 * any photo has one (a PDF repeats its only text). The reader votes across them.
 */
export function passTexts(results: readonly TextResult[]): string[] {
  const read = results.filter((result) => result.ok);
  const main = read.map((result) => result.text).join('\n');
  if (read.every((result) => result.alternate === undefined)) return [main];
  return [main, read.map((result) => result.alternate ?? result.text).join('\n')];
}

export function newestFirst<T>(kept: readonly T[], latest: readonly T[]): T[] {
  return [...latest, ...kept];
}

export interface DocumentReader {
  readonly slots: Readonly<Record<Slot, SlotState>>;
  readonly busy: boolean;
  readonly files: readonly SelectedDocument[];
  readonly read: (slot: Slot, files: readonly File[]) => void;
  readonly remove: (id: string) => void;
  readonly snapshot: () => StoredFileRecord[];
  readonly restore: (records: readonly StoredFileRecord[]) => void;
  readonly reset: () => void;
}

function fileError(file: File): string | undefined {
  if (file.size === 0) return 'El archivo está vacío.';
  if (file.size > MAX_DOCUMENT_BYTES) return 'El archivo pesa más de 20 MB.';
  if (!isAllowedDocumentMime(file.type)) return 'Elige una foto JPG, PNG, WebP, HEIC o un PDF.';
  return undefined;
}

/** Keep the selected original even if its text cannot be read. The INE slot additionally checks
 * that it shows a recognized front or back and that the same side is only attached once. */
export function reviewedOriginal(
  selected: SelectedDocument,
  result: TextResult,
  kept: readonly SelectedDocument[],
): { document: SelectedDocument } | { problem: string } {
  if (selected.slot !== 'ine') return { document: selected };
  if (!result.ok)
    return { problem: 'No se pudo reconocer la INE. Sube una foto del frente o la vuelta.' };
  const sides = ineSides(result.text, new Date());
  const taken = kept.flatMap((item) => item.sides ?? []);
  const problem = ineRejection(sides, taken);
  return problem === undefined ? { document: { ...selected, sides } } : { problem };
}

function restoredSlotState(
  slot: Slot,
  records: readonly StoredFileRecord[],
): SlotState {
  const items = records.filter((item) => item.slot === slot);
  if (items.length === 0) return EMPTY;
  let error: string | undefined;
  for (const item of items) {
    if (item.textResult?.ok === false) {
      error ??= `${item.file.name}: ${READ_ERROR[item.textResult.error]}`;
    }
  }
  if (error !== undefined) return { status: 'error', progress: 1, message: error };
  const message =
    items.length === 1
      ? 'Archivo guardado en borrador'
      : `${String(items.length)} archivos guardados en borrador`;
  return { status: 'listo', progress: 1, message };
}

export function useDocumentReader(onText: OnText): DocumentReader {
  const [slots, setSlots] = useState<Record<Slot, SlotState>>(INITIAL);
  const [files, setFiles] = useState<readonly SelectedDocument[]>([]);
  const kept = useRef<SelectedDocument[]>([]);
  const readings = useRef(new Map<string, TextResult>());
  const queue = useRef<Promise<void>>(Promise.resolve());
  const alive = useRef(true);
  const handler = useRef(onText);
  useEffect(() => {
    handler.current = onText;
  });
  useEffect(() => {
    alive.current = true;
    const results = readings.current;
    return () => {
      alive.current = false;
      kept.current = [];
      results.clear();
      void releaseOcr();
    };
  }, []);

  const update = useCallback((slot: Slot, state: SlotState): void => {
    if (alive.current) setSlots((current) => ({ ...current, [slot]: state }));
  }, []);

  const publish = useCallback(
    (slot: Slot, error?: string): void => {
      const selected = kept.current.filter((item) => item.slot === slot);
      const results: TextResult[] = [];
      for (const { id, file } of selected) {
        const result = readings.current.get(id);
        if (result !== undefined) results.push(result);
        if (result?.ok === false) error ??= `${file.name}: ${READ_ERROR[result.error]}`;
      }
      const found = handler.current(slot, passTexts(results));
      if (selected.length === 0 && error === undefined) {
        update(slot, EMPTY);
        return;
      }
      const count =
        found > 0 ? `${String(found)} ${found === 1 ? 'dato leído' : 'datos leídos'}` : '';
      const joined = [count, error].filter(Boolean).join('. ');
      const message = joined === '' ? 'Captura a mano los datos que falten.' : joined;
      update(slot, { status: error === undefined ? 'listo' : 'error', message, progress: 1 });
    },
    [update],
  );

  const readAll = useCallback(
    async (slot: Slot, selection: readonly File[]): Promise<void> => {
      let error: string | undefined;
      const latest: SelectedDocument[] = [];
      for (const [i, file] of selection.entries()) {
        if (!alive.current) return;
        if (kept.current.length + latest.length >= MAX_DOCUMENTS_PER_SAVE) {
          error = `Máximo ${String(MAX_DOCUMENTS_PER_SAVE)} archivos por carga.`;
          break;
        }
        const invalid = fileError(file);
        if (invalid !== undefined) {
          error = `${file.name}: ${invalid}`;
          continue;
        }
        const id = crypto.randomUUID();
        const progress = (part: number): void => {
          update(slot, {
            status: 'leyendo',
            progress: (i + part) / selection.length,
            message: '',
          });
        };
        progress(0);
        const result = await readFileText(file, progress);
        const checked = reviewedOriginal({ file, slot, id }, result, [...latest, ...kept.current]);
        if ('problem' in checked) {
          error = `${file.name}: ${checked.problem}`;
          continue;
        }
        latest.push(checked.document);
        readings.current.set(id, result);
      }
      if (!alive.current) return;
      kept.current = newestFirst(kept.current, latest);
      setFiles(kept.current);
      publish(slot, error);
    },
    [publish, update],
  );

  const read = useCallback(
    (slot: Slot, selection: readonly File[]) => {
      if (selection.length === 0) return;
      update(slot, { status: 'leyendo', progress: 0, message: '' });
      queue.current = queue.current
        .then(() => readAll(slot, selection))
        .catch(() => {
          update(slot, {
            status: 'error',
            progress: 0,
            message: 'No se pudo agregar el archivo. Vuelve a seleccionarlo.',
          });
        });
    },
    [readAll, update],
  );

  const remove = useCallback(
    (id: string) => {
      const removed = kept.current.find((item) => item.id === id);
      if (removed === undefined) return;
      kept.current = kept.current.filter((item) => item.id !== id);
      readings.current.delete(id);
      setFiles(kept.current);
      publish(removed.slot);
    },
    [publish],
  );

  const snapshot = useCallback(
    (): StoredFileRecord[] =>
      kept.current.map((item) => {
        const textResult = readings.current.get(item.id);
        return {
          id: item.id,
          slot: item.slot,
          file: item.file,
          ...(item.sides === undefined ? {} : { sides: item.sides }),
          ...(textResult === undefined ? {} : { textResult }),
        };
      }),
    [],
  );

  const restore = useCallback((records: readonly StoredFileRecord[]) => {
    const restoredDocs: SelectedDocument[] = [];
    readings.current.clear();
    for (const record of records) {
      restoredDocs.push({
        id: record.id,
        slot: record.slot,
        file: record.file,
        ...(record.sides === undefined ? {} : { sides: record.sides }),
      });
      if (record.textResult !== undefined) {
        readings.current.set(record.id, record.textResult);
      }
    }
    kept.current = restoredDocs;
    setFiles(restoredDocs);
    const nextSlots = { ...INITIAL };
    for (const slot of ALL_SLOTS) {
      nextSlots[slot] = restoredSlotState(slot, records);
    }
    setSlots(nextSlots);
  }, []);

  const reset = useCallback(() => {
    kept.current = [];
    readings.current.clear();
    setFiles([]);
    setSlots(INITIAL);
  }, []);

  const busy = Object.values(slots).some((state) => state.status === 'leyendo');

  return useMemo(
    () => ({
      slots,
      files,
      busy,
      read,
      remove,
      snapshot,
      restore,
      reset,
    }),
    [slots, files, busy, read, remove, snapshot, restore, reset],
  );
}
