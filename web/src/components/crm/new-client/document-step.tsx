'use client';

import { useState, type JSX, type ReactNode } from 'react';
import { ALLOWED_DOCUMENT_MIMES } from '@/lib/crm/client-documents';
import { Button, buttonClass } from '../controls/button';
import { PropRow } from '../controls/field';
import { SelectInput } from '../controls/select-input';
import { CheckIcon, CloseIcon, IconButton } from '../icons';
import type { SelectedDocument, Slot, SlotState } from './use-document-reader';

const SLOTS = [
  { slot: 'ine', title: 'INE', hint: 'Frente y vuelta' },
  { slot: 'domicilio', title: 'Comprobante de domicilio', hint: 'Domicilio del cliente' },
  { slot: 'poliza', title: 'Póliza', hint: 'Una póliza por carga' },
] as const;

const SIDE_LABEL = { frente: 'Frente', vuelta: 'Vuelta' } as const;

interface Props {
  slots: Readonly<Record<Slot, SlotState>>;
  files: readonly SelectedDocument[];
  onRemove: (id: string) => void;
  policyOnly?: boolean | undefined;
  busy: boolean;
  onFiles: (slot: Slot, files: readonly File[]) => void;
  onManual: () => void;
  onNext: () => void;
}

export function DocumentStep(props: Props): JSX.Element {
  const [vehicleSlot, setVehicleSlot] = useState<'tarjeta' | 'factura'>(() =>
    props.files.find((item) => item.slot === 'factura' || item.slot === 'tarjeta')?.slot ===
    'factura'
      ? 'factura'
      : 'tarjeta',
  );
  const shared = (slot: Slot) => ({
    busy: props.busy,
    state: props.slots[slot],
    files: props.files.filter((item) => item.slot === slot),
    onRemove: props.onRemove,
    onFiles: (files: readonly File[]) => { props.onFiles(slot, files); },
  });
  return (
    <div className="space-y-4">
      <p className="text-sm text-neutral-600">
        Se leen en este dispositivo. Los archivos originales se guardan en la ficha al confirmar.
      </p>
      <div className={props.policyOnly === true ? '' : 'grid gap-3 sm:grid-cols-2'}>
        {SLOTS.filter((item) => props.policyOnly !== true || item.slot === 'poliza').map(
          ({ slot, title, hint }) => (
            <DocumentCard key={slot} title={title} hint={hint} ine={slot === 'ine'} {...shared(slot)} />
          ),
        )}
        {props.policyOnly !== true && (
          <DocumentCard
            {...shared(vehicleSlot)}
            files={props.files.filter((item) => item.slot === 'tarjeta' || item.slot === 'factura')}
            title="Documento del auto"
            hint={
              <PropRow label="Tipo de documento" stacked>
                <SelectInput
                  label="Tipo de documento del auto"
                  value={vehicleSlot}
                  disabled={props.busy}
                  options={[
                    { value: 'tarjeta', label: 'Tarjeta de circulación' },
                    { value: 'factura', label: 'Factura' },
                  ]}
                  onChange={setVehicleSlot}
                />
              </PropRow>
            }
          />
        )}
      </div>
      <div className="flex items-center justify-between gap-3 pt-2">
        <Button variant="link" disabled={props.busy} onClick={props.onManual}>
          Llenar a mano
        </Button>
        <Button
          variant="primary"
          disabled={props.files.length === 0 || props.busy}
          onClick={props.onNext}
        >
          Revisar datos
        </Button>
      </div>
    </div>
  );
}

function DocumentCard(props: {
  title: string;
  hint: ReactNode;
  busy: boolean;
  files: readonly SelectedDocument[];
  onRemove: (id: string) => void;
  state: SlotState;
  onFiles: (files: readonly File[]) => void;
  /** The INE takes one photo of each side and nothing else. */
  ine?: boolean;
}): JSX.Element {
  const [over, setOver] = useState(false);

  const take = (list: FileList | null): void => {
    if (props.busy) return;
    props.onFiles(list === null ? [] : Array.from(list));
  };
  const taken = props.files.flatMap((item) => item.sides ?? []);
  const full = props.ine === true && taken.length >= 2;
  const photoLabel =
    props.ine === true
      ? taken.includes('frente') ? 'Foto de la vuelta' : 'Foto del frente'
      : props.files.length > 0 ? 'Agregar otra foto' : 'Tomar foto';
  return (
    <section
      aria-label={props.title}
      className={`space-y-3 rounded-lg border p-4 ${over ? 'border-neutral-900 bg-neutral-50' : 'border-neutral-200'}`}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(!props.busy);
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
        <div className="mt-1 text-[13px] text-neutral-600">{props.hint}</div>
      </div>
      {!full && (
        <div className="flex flex-wrap gap-2">
          <FilePicker label={photoLabel} camera disabled={props.busy} onFiles={take} />
          <FilePicker label="Subir archivo" camera={false} disabled={props.busy} onFiles={take} />
        </div>
      )}
      {props.files.length > 0 && (
        <ul className="space-y-1">
          {props.files.map(({ id, file, slot, sides }) => (
            <li
              key={id}
              className="flex min-w-0 items-center justify-between gap-1 text-[13px] text-neutral-700"
            >
              <span className="min-w-0 break-all">
                {slot === 'tarjeta' ? 'Tarjeta · ' : slot === 'factura' ? 'Factura · ' : ''}
                {sides === undefined ? '' : `${sides.map((side) => SIDE_LABEL[side]).join(' y ')} · `}
                {file.name}
              </span>
              <IconButton
                label={`Quitar ${file.name}`}
                disabled={props.busy}
                onClick={() => { props.onRemove(id); }}
              >
                <CloseIcon />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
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
  // The camera button hides on mouse screens, where `capture` has no camera to open. A plain `hidden`
  // loses to the button's own `inline-flex`, so the media variant does it.
  const display = props.camera ? 'pointer-fine:hidden' : '';
  return (
    <label
      aria-disabled={props.disabled}
      className={`${buttonClass({ variant: 'secondary', size: 'sm' })} ${display} cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-neutral-700`}
    >
      {props.label}
      <input
        type="file"
        className="sr-only"
        disabled={props.disabled}
        accept={props.camera ? 'image/*' : ALLOWED_DOCUMENT_MIMES.join(',')}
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
      {state.status === 'listo' ? (
        <span aria-hidden="true" className="mr-1 inline-flex align-middle">
          <CheckIcon />
        </span>
      ) : null}
      {state.message}
    </p>
  );
}
