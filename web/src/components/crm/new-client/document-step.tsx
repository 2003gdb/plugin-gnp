'use client';

import { useRef, useState, type JSX, type ReactNode } from 'react';
import { ALLOWED_DOCUMENT_MIMES } from '@/lib/crm/client-documents';
import { Button, buttonClass } from '../controls/button';
import { FileDropzone } from '../controls/file-dropzone';
import { PropRow } from '../controls/field';
import { SelectInput } from '../controls/select-input';
import { CheckIcon, CloseIcon, IconButton } from '../icons';
import { uploadedIneSides } from './intake-flow';
import type { SelectedDocument, Slot, SlotState } from './use-document-reader';

const SLOTS = [
  { slot: 'ine', title: 'INE' },
  { slot: 'domicilio', title: 'Comprobante de domicilio' },
  { slot: 'poliza', title: 'Póliza' },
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
  return (
    <div className="space-y-4">
      <p className="text-sm text-neutral-600">
        Se leen en este dispositivo. Los archivos originales se guardan en la ficha al confirmar.
      </p>
      <div className={props.policyOnly === true ? '' : 'grid gap-3 sm:grid-cols-2'}>
        {SLOTS.filter((item) => props.policyOnly !== true || item.slot === 'poliza').map(
          ({ slot }) => (
            <IntakeUpload key={slot} {...props} kind={slot} showTitle />
          ),
        )}
        {props.policyOnly !== true && <IntakeUpload {...props} kind="vehicle" showTitle />}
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

export function IntakeUpload(
  props: Pick<Props, 'busy' | 'files' | 'slots' | 'onRemove' | 'onFiles'> & {
    kind: 'ine' | 'domicilio' | 'poliza' | 'vehicle';
    showTitle?: boolean;
  },
): JSX.Element {
  const [vehicleSlot, setVehicleSlot] = useState<'tarjeta' | 'factura'>(() =>
    props.files.some((file) => file.slot === 'factura') ? 'factura' : 'tarjeta',
  );
  const slot = props.kind === 'vehicle' ? vehicleSlot : props.kind;
  const files = props.files.filter((file) =>
    props.kind === 'vehicle'
      ? file.slot === 'tarjeta' || file.slot === 'factura'
      : file.slot === slot,
  );
  const document = SLOTS.find((item) => item.slot === slot);
  return (
    <DocumentCard
      title={document?.title ?? 'Documento del auto'}
      vehiclePicker={
        props.kind === 'vehicle' ? (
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
        ) : undefined
      }
      ine={slot === 'ine'}
      showTitle={props.showTitle === true}
      busy={props.busy}
      state={props.slots[slot]}
      files={files}
      onRemove={props.onRemove}
      onFiles={(selected) => {
        props.onFiles(slot, selected);
      }}
    />
  );
}

function DocumentCard(props: {
  title: string;
  vehiclePicker: ReactNode;
  busy: boolean;
  files: readonly SelectedDocument[];
  onRemove: (id: string) => void;
  state: SlotState;
  onFiles: (files: readonly File[]) => void;
  /** The INE takes one photo of each side and nothing else. */
  ine?: boolean;
  showTitle: boolean;
}): JSX.Element {
  const input = useRef<HTMLInputElement>(null);
  const taken = uploadedIneSides(props.files);
  const full = props.ine === true && taken.size === 2;
  const nextSide = taken.has('frente') ? 'reverso' : 'frente';
  const missingSide = props.ine === true && taken.size === 1;
  const photoLabel =
    props.ine === true
      ? `Foto del ${nextSide}`
      : props.files.length > 0
        ? 'Agregar otra foto'
        : 'Tomar foto';
  const pickerLabel = missingSide
    ? `Agregar ${nextSide}`
    : props.files.length === 0
      ? 'Elegir archivos'
      : 'Agregar archivos';
  const format = missingSide
    ? 'PDF o foto'
    : props.ine === true
      ? 'PDF o fotos del frente y la vuelta de la INE'
      : 'PDF o fotos';
  return (
    <section
      aria-label={props.title}
      className="space-y-2.5"
      onDragOver={(event) => {
        event.preventDefault();
      }}
      onDrop={(event) => {
        event.preventDefault();
      }}
    >
      {props.showTitle ? <h3 className="text-sm font-semibold">{props.title}</h3> : null}
      {props.vehiclePicker}
      {!full && (
        <>
          <FileDropzone
            label={pickerLabel}
            hint={
              <>
                <span className="hidden sm:inline">O arrástralos aquí · </span>
                {format}
              </>
            }
            disabled={props.busy}
            onChooseFiles={() => {
              input.current?.click();
            }}
            onFiles={props.onFiles}
          />
          <input
            ref={input}
            type="file"
            hidden
            disabled={props.busy}
            accept={ALLOWED_DOCUMENT_MIMES.join(',')}
            multiple
            onChange={(event) => {
              props.onFiles(Array.from(event.currentTarget.files ?? []));
              event.currentTarget.value = '';
            }}
          />
          <CameraPicker label={photoLabel} disabled={props.busy} onFiles={props.onFiles} />
        </>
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
                {sides === undefined
                  ? ''
                  : `${sides.map((side) => SIDE_LABEL[side]).join(' y ')} · `}
                {file.name}
              </span>
              <IconButton
                label={`Quitar ${file.name}`}
                disabled={props.busy}
                onClick={() => {
                  props.onRemove(id);
                }}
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

/** A separate mobile picker opens the rear camera so each INE side can be taken in order. */
function CameraPicker(props: {
  label: string;
  disabled: boolean;
  onFiles: (files: File[]) => void;
}): JSX.Element {
  return (
    <label
      aria-disabled={props.disabled}
      className={`${buttonClass({ variant: 'link', size: 'sm' })} pointer-fine:hidden cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-neutral-700`}
    >
      {props.label}
      <input
        type="file"
        className="sr-only"
        disabled={props.disabled}
        accept="image/*"
        capture="environment"
        onChange={(event) => {
          props.onFiles(Array.from(event.currentTarget.files ?? []));
          event.currentTarget.value = '';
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
