'use client';

// Step 1: the INE and the policy. Take a photo (phone), upload photos or a PDF, or drop files here.
import { useState, type JSX } from 'react';
import type { Slot, SlotState } from './use-document-reader';

const SLOTS: readonly { slot: Slot; title: string; hint: string }[] = [
  { slot: 'ine', title: 'INE', hint: 'Frente y vuelta' },
  { slot: 'poliza', title: 'Póliza', hint: 'Fotos o PDF' },
];

// No display class here: each picker sets its own.
const BUTTON =
  'press items-center rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm hover:bg-neutral-50';

interface Props {
  slots: Readonly<Record<Slot, SlotState>>;
  busy: boolean;
  onFiles: (slot: Slot, files: readonly File[]) => void;
  onManual: () => void;
  onNext: () => void;
}

export function DocumentStep(props: Props): JSX.Element {
  const anyRead = props.slots.ine.status === 'listo' || props.slots.poliza.status === 'listo';
  return (
    <div className="space-y-4">
      <p className="text-sm text-neutral-500">
        Se leen en este dispositivo. Las fotos no se guardan.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {SLOTS.map(({ slot, title, hint }) => (
          <DocumentCard
            key={slot}
            title={title}
            hint={hint}
            state={props.slots[slot]}
            onFiles={(files) => {
              props.onFiles(slot, files);
            }}
          />
        ))}
      </div>
      <div className="flex items-center justify-between gap-3 pt-2">
        <button
          type="button"
          className="text-sm text-neutral-600 underline underline-offset-2"
          onClick={props.onManual}
        >
          Llenar a mano
        </button>
        <button
          type="button"
          disabled={!anyRead || props.busy}
          className="press rounded-md bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
          onClick={props.onNext}
        >
          Revisar datos
        </button>
      </div>
    </div>
  );
}

function DocumentCard(props: {
  title: string;
  hint: string;
  state: SlotState;
  onFiles: (files: readonly File[]) => void;
}): JSX.Element {
  const [over, setOver] = useState(false);
  const reading = props.state.status === 'leyendo';
  const take = (list: FileList | null): void => {
    props.onFiles(list === null ? [] : Array.from(list));
  };
  return (
    <section
      aria-label={props.title}
      className={`space-y-3 rounded-lg border p-4 ${over ? 'border-neutral-900 bg-neutral-50' : 'border-neutral-200'}`}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => {
        setOver(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        take(event.dataTransfer.files);
      }}
    >
      <div>
        <h3 className="text-sm font-semibold">{props.title}</h3>
        <p className="text-[13px] text-neutral-500">{props.hint}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <FilePicker label="Tomar foto" camera disabled={reading} onFiles={take} />
        <FilePicker label="Subir archivo" camera={false} disabled={reading} onFiles={take} />
      </div>
      <SlotStatus state={props.state} />
    </section>
  );
}

/** A button-looking label around a file input that stays focusable for the keyboard. */
function FilePicker(props: {
  label: string;
  camera: boolean;
  disabled: boolean;
  onFiles: (list: FileList | null) => void;
}): JSX.Element {
  // "Tomar foto" shows only on touch screens, where `capture` opens the camera.
  const display = props.camera ? 'hidden pointer-coarse:inline-flex' : 'inline-flex';
  return (
    <label
      className={`${BUTTON} ${display} cursor-pointer focus-within:ring-2 focus-within:ring-neutral-900 ${props.disabled ? 'pointer-events-none opacity-40' : ''}`}
    >
      {props.label}
      <input
        type="file"
        className="sr-only"
        disabled={props.disabled}
        accept={props.camera ? 'image/*' : 'image/*,application/pdf'}
        multiple={!props.camera}
        capture={props.camera ? 'environment' : undefined}
        onChange={(event) => {
          props.onFiles(event.target.files);
          // The same photo can be picked again after a failed reading.
          event.target.value = '';
        }}
      />
    </label>
  );
}

function SlotStatus({ state }: { state: SlotState }): JSX.Element | null {
  if (state.status === 'vacio') return null;
  if (state.status === 'leyendo')
    return (
      <div role="status" className="space-y-1">
        <p className="text-[13px] text-neutral-600">Leyendo…</p>
        <div className="h-1 overflow-hidden rounded bg-neutral-100">
          <div
            className="h-full bg-neutral-900 transition-[width]"
            style={{ width: `${String(Math.round(state.progress * 100))}%` }}
          />
        </div>
      </div>
    );
  return (
    <p
      role={state.status === 'error' ? 'alert' : 'status'}
      className={`text-[13px] ${state.status === 'error' ? 'text-red-700' : 'text-neutral-600'}`}
    >
      {state.status === 'listo' ? '✓ ' : ''}
      {state.message}
    </p>
  );
}
