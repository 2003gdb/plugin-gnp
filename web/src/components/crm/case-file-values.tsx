import type { JSX } from 'react';
import type {
  CaseFileFactVersionRow,
  CaseSubjectRow,
  CaptureCatalogField,
} from '@insurance-agent-platform/contracts';
import type { CaseFile } from '@/lib/engine-portal/case-file';
import { normalizedValueText } from './normalized-value';
import { CASE_STAGE, PROFILE_STATE } from './case-labels';
import { currentList } from '@/lib/engine-portal/catalog-values';

export function fieldLabel(field: string): string {
  return field.replaceAll('_', ' ').replaceAll('.', ' · ');
}

export function subjectLabel(subject: CaseSubjectRow, subjects: CaseFile['subjects']): string {
  if (subject.subject_kind === 'request') return 'Solicitud';
  const peers = subjects.filter((row) => row.subject_kind === subject.subject_kind);
  const position = peers.findIndex((row) => row.subject_id === subject.subject_id) + 1;
  const name = subject.subject_kind === 'person' ? 'Persona' : 'Vehículo';
  return `${name} ${String(position)}${subject.roles.length === 0 ? '' : ` · ${subject.roles.join(', ')}`}`;
}

const STATUS: Readonly<Record<NonNullable<CaseFileFactVersionRow['status']>, string>> = {
  DECLARED: 'Declarado',
  EXTRACTED_UNCONFIRMED: 'Extraído; sin confirmar',
  CONFIRMED_BY_CUSTOMER: 'Confirmado por el cliente',
  VERIFIED_BY_PROVIDER: 'Verificado por proveedor',
  UNKNOWN: 'No sabe',
  REFUSED: 'Prefirió no responder',
  NOT_APPLICABLE: 'No aplica',
};

function sourceLabel(row: CaseFileFactVersionRow): string {
  return row.source_kind === 'system'
    ? row.source_origin === 'agent'
      ? 'Capturado por César'
      : 'Sistema'
    : row.source_kind === 'customer_message'
      ? 'Mensaje del cliente'
      : row.source_kind === 'document'
        ? 'Documento'
        : 'Regla del motor';
}

function factValue(row: CaseFileFactVersionRow, metadata: CaptureCatalogField | undefined): string {
  if (row.is_retraction) return 'Retirado';
  if (metadata?.type.kind === 'multi_enum' && row.value_normalized !== null) {
    const selected = currentList(metadata, row.value_normalized);
    return selected.ok
      ? selected.value.map((code) => code.replaceAll('_', ' ')).join(', ')
      : 'Lista guardada pendiente de revisión';
  }
  return row.value_normalized === null
    ? row.status === null
      ? 'Sin valor'
      : STATUS[row.status]
    : normalizedValueText(row.value_normalized);
}

export function FactVersion({
  row,
  references = false,
  metadata,
}: {
  readonly row: CaseFileFactVersionRow;
  readonly references?: boolean;
  readonly metadata?: CaptureCatalogField | undefined;
}): JSX.Element {
  return (
    <div className="space-y-1 text-sm">
      <p className="whitespace-pre-wrap break-words font-medium">{factValue(row, metadata)}</p>
      <p className="text-neutral-600">
        Versión {row.version} · {row.status === null ? 'Retiro' : STATUS[row.status]}
        {' · '}
        {sourceLabel(row)}
      </p>
      <p className="text-neutral-500">{row.recorded_at}</p>
      {row.value_original === null ? null : (
        <p className="whitespace-pre-wrap break-words text-neutral-600">
          Texto de origen: {row.value_original}
        </p>
      )}
      {row.evidence_excerpt === null ? null : <blockquote>{row.evidence_excerpt}</blockquote>}
      {references ? <FactReferences row={row} /> : null}
    </div>
  );
}

function FactReferences({ row }: { readonly row: CaseFileFactVersionRow }): JSX.Element {
  return (
    <div className="break-all text-xs text-neutral-500">
      {row.question_id === null ? null : <p>Referencia de pregunta: {row.question_id}</p>}
      {row.source_group_id === null ? null : <p>Fuente: grupo {row.source_group_id}</p>}
      {row.source_document_id === null ? null : <p>Fuente: documento {row.source_document_id}</p>}
    </div>
  );
}

function assistantLabel(file: CaseFile): string {
  if (file.status.consent_refused) return 'Asistente detenido para este caso.';
  if (file.status.agent_talking) return 'César tiene la conversación.';
  return file.status.assistant_enabled ? 'Asistente habilitado.' : 'Asistente apagado.';
}
export function CaseSummary({ file }: { readonly file: CaseFile }): JSX.Element {
  const status = file.status;
  return (
    <section aria-label="Estado y consentimiento" className="space-y-3 rounded-2xl border p-5">
      <p>
        {CASE_STAGE[status.crm_stage]} · Turno {status.last_turn}
      </p>
      <p>
        {status.consent_refused
          ? 'Uso de datos rechazado. Seguimiento automático detenido; requiere revisión humana.'
          : status.consent_pending
            ? 'Aviso de privacidad pendiente de aceptación.'
            : 'Sin aviso pendiente ni rechazo registrado.'}
      </p>
      {status.review ? (
        <p className="font-medium text-amber-800">Revisión humana requerida</p>
      ) : null}
      <p className="text-sm text-neutral-600">{assistantLabel(file)}</p>
      <p className="text-sm">
        Preguntas pendientes de respuesta: {status.awaiting_questions.length}
      </p>
    </section>
  );
}

export function CasePending({ file }: { readonly file: CaseFile }): JSX.Element {
  return (
    <section className="space-y-3" aria-label="Pendientes por perfil">
      <h2 className="text-lg font-semibold">Pendientes por perfil</h2>
      <p className="text-sm text-neutral-600">
        La suficiencia para cotizar depende de cada perfil verificado.
      </p>
      {file.pending.length === 0 ? (
        <p>No hay una evaluación de perfiles disponible.</p>
      ) : (
        file.pending.map((profile) => (
          <article key={profile.profile_id} className="rounded-xl border p-4">
            <h3 className="font-medium">{profile.profile_id}</h3>
            <p>
              {PROFILE_STATE[profile.state]} · Turno evaluado {profile.assessed_turn}
            </p>
            {!profile.applies ? (
              <p className="text-amber-800">
                {profile.not_applying_reason === 'disabled'
                  ? 'Perfil desactivado.'
                  : 'Perfil sin configurar. No acredita que el caso esté listo.'}
              </p>
            ) : null}
            <p className="text-sm">Preguntas pendientes: {profile.questions.length}</p>
            <ul className="list-inside list-disc text-sm">
              {profile.fields.map((field, index) => (
                <li key={`${field.field}-${String(index)}`}>
                  {fieldLabel(field.field)}
                  {field.role === null ? '' : ` · rol ${field.role}`}
                  {field.subject_id === null
                    ? ' · Falta identificar al sujeto; no se asignará uno automáticamente.'
                    : ''}
                </li>
              ))}
            </ul>
          </article>
        ))
      )}
    </section>
  );
}
