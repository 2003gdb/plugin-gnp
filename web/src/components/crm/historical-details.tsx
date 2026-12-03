import type { JSX } from 'react';
import type { ClientDetail } from '@/lib/crm/clients-data';
import { PropRow, PropSection } from './props';
import { stageLabel } from './format';
/** True when the old portal left anything for this client: a column or a visible note. */
export function hasHistory(detail: ClientDetail): boolean {
  const columns = [
    detail.rfc,
    detail.vin,
    detail.plates,
    detail.policy_number,
    detail.policy_start_on,
    detail.coverage,
  ];
  const data = detail.data;
  const notes =
    typeof data === 'object' && !Array.isArray(data)
      ? Object.keys(data).some((k) => !k.startsWith('_'))
      : true;
  return columns.some((v) => v !== null && v !== '') || notes;
}
export function HistoricalDetails({ detail }: { detail: ClientDetail }): JSX.Element {
  const columns = [
    ['Etapa anterior', stageLabel(detail.stage)],
    ['RFC anterior', detail.rfc],
    ['Serie / VIN anterior', detail.vin],
    ['Placas anteriores', detail.plates],
    ['Póliza registrada', detail.policy_number],
    ['Inicio registrado', detail.policy_start_on],
    ['Coberturas / necesidades registradas', detail.coverage],
    ['Último contacto de la agenda anterior', detail.lastContact],
  ];
  return (
    <PropSection title="Datos históricos · solo lectura">
      <p className="pb-2 text-xs text-neutral-500">
        Origen: portal anterior. No se atribuyen automáticamente a una persona, vehículo, póliza o
        expediente.
      </p>
      {columns.map(([label, value]) => (
        <PropRow key={label} label={label ?? ''}>
          <p className="break-words px-2 py-1.5">{value ?? 'Sin dato'}</p>
        </PropRow>
      ))}
      <HistoricalNotes value={detail.data} />
    </PropSection>
  );
}
function HistoricalNotes({ value }: { value: unknown }): JSX.Element {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return (
      <div className="space-y-2 pt-3">
        <h4 className="text-sm font-medium">Anotación anterior sin estructura</h4>
        <pre className="whitespace-pre-wrap break-words text-sm">{JSON.stringify(value)}</pre>
      </div>
    );
  }
  const entries = Object.entries(value).filter(([key]) => !key.startsWith('_'));
  return (
    <div className="space-y-2 pt-3">
      <h4 className="text-sm font-medium">Anotaciones del bot anterior</h4>
      {entries.length === 0 ? (
        <p className="text-sm text-neutral-500">Sin anotaciones visibles.</p>
      ) : (
        entries.map(([key, item]) => (
          <PropRow key={key} label={`Dato anterior: ${key}`}>
            <p className="whitespace-pre-wrap break-words px-2 py-1.5">
              {typeof item === 'string' ? item : JSON.stringify(item)}
            </p>
          </PropRow>
        ))
      )}
    </div>
  );
}
