'use client';

import { useState, useTransition } from 'react';
import type { JSX } from 'react';
import type { ActionAccepted, CaseSubjectRow } from '@insurance-agent-platform/contracts';
import { Button, ErrorText } from '@/components/ui';
import type { CaseFile } from '@/lib/engine-portal/case-file';
import { currentVersion } from '@/lib/engine-portal/correction';
import { ISSUE_TEXT } from '@/lib/engine-portal/result';
import type { PortalResult } from '@/lib/engine-portal/result';
import { CaseControls } from './case-controls';
import { controlActionLabel } from '@/lib/engine-portal/control-progress';
import type { ControlOperations } from './use-engine-control';
import { CaseCorrection } from './case-correction';
import { NewCaseField } from './new-case-field';
import { CommonAutoIntake } from './common-auto-intake';
import type { CorrectionOperations } from './case-correction';
import { NOTICE_TEXT, REJECTION_TEXT } from './case-labels';
import {
  CasePending,
  CaseSummary,
  FactVersion,
  fieldLabel,
  subjectLabel,
} from './case-file-values';

interface CaseOperations {
  readonly submit: (input: unknown) => Promise<PortalResult<ActionAccepted>>;
  readonly inspect: (
    conversationId: string,
    actionId: string,
  ) => Promise<PortalResult<ActionAccepted>>;
  readonly refresh: (conversationId: string) => Promise<PortalResult<CaseFile>>;
}

const REFRESH_ERROR =
  'No se pudo actualizar la vista; los datos pueden estar desactualizados. Consulta el estado de la solicitud antes de repetirla.';

interface FieldsProps {
  readonly file: CaseFile;
  readonly operations: CorrectionOperations;
  readonly canEdit: boolean;
}

function CaseField(
  props: FieldsProps & { readonly subjectId: string; readonly field: string },
): JSX.Element {
  const { file, subjectId, field } = props;
  const versions = file.versions
    .filter((row) => row.subject_id === subjectId && row.field === field)
    .toSorted((a, b) => b.version - a.version);
  const current = versions.find((row) => row.is_current);
  const version = currentVersion(file, { subjectId, field });
  const metadata = file.catalog.ok
    ? file.catalog.value.fields.find(
        (entry) =>
          entry.field === field &&
          file.subjects.some(
            (subject) => subject.subject_id === subjectId && subject.subject_kind === entry.subject,
          ),
      )
    : undefined;
  return (
    <div className="space-y-3 border-t pt-3">
      <h4 className="text-sm font-medium">{fieldLabel(field)}</h4>
      {current === undefined ? (
        <p>Dato pendiente · versión 0</p>
      ) : (
        <FactVersion row={current} metadata={metadata} />
      )}
      <details>
        <summary className="cursor-pointer py-2 text-sm">
          Historial y fuentes ({versions.length})
        </summary>
        <ul className="space-y-3">
          {versions.map((row) => (
            <li key={row.version}>
              <FactVersion row={row} references metadata={metadata} />
            </li>
          ))}
        </ul>
      </details>
      <CaseCorrection
        key={`${subjectId}:${field}:${String(version)}`}
        target={{ conversationId: file.status.conversation_id, subjectId, field, version }}
        operations={props.operations}
        disabled={!props.canEdit}
        metadata={metadata}
        current={current?.value_normalized}
      />
    </div>
  );
}

function CaseSubject(props: FieldsProps & { readonly subject: CaseSubjectRow }): JSX.Element {
  const { file, subject } = props;
  const fields = [
    ...new Set([
      ...file.versions
        .filter((row) => row.subject_id === subject.subject_id)
        .map((row) => row.field),
      ...(file.autoIntake.ok
        ? file.autoIntake.value.fields
            .filter((field) => field.subject_id === subject.subject_id)
            .map((field) => field.field)
        : []),
      ...file.pending
        .filter((profile) => profile.applies)
        .flatMap((profile) =>
          profile.fields
            .filter((field) => field.subject_id === subject.subject_id)
            .map((field) => field.field),
        ),
    ]),
  ].sort();
  return (
    <article className="space-y-3 rounded-2xl border p-5">
      <h3 className="font-semibold">{subjectLabel(subject, file.subjects)}</h3>
      {fields.length === 0 ? (
        <p className="text-sm text-neutral-600">Sin datos capturados para este sujeto.</p>
      ) : (
        fields.map((field) => (
          <CaseField key={field} {...props} subjectId={subject.subject_id} field={field} />
        ))
      )}
      <NewCaseField
        file={file}
        subject={subject}
        operations={props.operations}
        disabled={!props.canEdit}
      />
    </article>
  );
}

function CaseFields(props: FieldsProps): JSX.Element {
  return (
    <section className="space-y-4" aria-label="Datos del expediente">
      <h2 className="text-lg font-semibold">Datos, sujetos e historial</h2>
      {props.file.subjects.map((subject) => (
        <CaseSubject key={subject.subject_id} {...props} subject={subject} />
      ))}
    </section>
  );
}

interface WorkspaceProps {
  readonly controls?: Omit<ControlOperations, 'reload'>;
  readonly canControl?: boolean;
  readonly initial: CaseFile;
  readonly operations: CaseOperations;
  readonly canEdit: boolean;
}
function useCaseData(initial: CaseFile, refresh: CaseOperations['refresh']) {
  const [file, setFile] = useState(initial);
  const [error, setError] = useState<string>();
  async function reload(): Promise<void> {
    try {
      const fresh = await refresh(file.status.conversation_id);
      if (fresh.ok) {
        setFile(fresh.value);
        setError(undefined);
      } else {
        const readFailed = ['unavailable', 'stale', 'invalid_data'].includes(fresh.error);
        setError(readFailed ? REFRESH_ERROR : ISSUE_TEXT[fresh.error]);
      }
    } catch {
      setError(REFRESH_ERROR);
    }
  }
  return { file, error, reload };
}

export function CaseWorkspace(props: WorkspaceProps): JSX.Element {
  const { file, error, reload } = useCaseData(props.initial, props.operations.refresh);
  const [pending, startTransition] = useTransition();
  const canEdit =
    props.canEdit &&
    !file.status.consent_pending &&
    !file.status.consent_refused &&
    file.catalog.ok &&
    error === undefined;
  return (
    <div className="space-y-6">
      <Button
        variant="secondary"
        disabled={pending}
        onClick={() => {
          startTransition(reload);
        }}
      >
        {pending ? 'Actualizando…' : 'Actualizar expediente'}
      </Button>
      <ErrorText>{error}</ErrorText>
      <CatalogAvailability file={file} />
      <CaseSummary file={file} />
      {!canEdit ? (
        <p className="text-sm text-amber-800">
          Esta vista permite consulta y revisión. Las correcciones están deshabilitadas.
        </p>
      ) : null}
      {props.controls === undefined ? null : (
        <CaseControls
          status={file.status}
          enabled={props.canControl === true && error === undefined}
          operations={{ ...props.controls, reload }}
        />
      )}
      <CasePending file={file} />
      <CommonAutoIntake file={file} />
      <CaseFields file={file} operations={{ ...props.operations, reload }} canEdit={canEdit} />
      <CaseNotices file={file} />
      <CaseMessages file={file} />
      <CaseActions file={file} />
    </div>
  );
}

function CatalogAvailability({ file }: { readonly file: CaseFile }): JSX.Element | null {
  if (file.catalog.ok) return null;
  return (
    <ErrorText>
      No está disponible el catálogo de captura. El expediente sigue en consulta; las correcciones
      están bloqueadas. {ISSUE_TEXT[file.catalog.error]}
    </ErrorText>
  );
}

function CaseNotices({ file }: { readonly file: CaseFile }): JSX.Element {
  return (
    <section className="space-y-2" aria-label="Avisos de revisión">
      <h2 className="text-lg font-semibold">Avisos de revisión humana</h2>
      {file.notices.length === 0 ? (
        <p>Sin avisos.</p>
      ) : (
        <ul className="space-y-2">
          {file.notices.map((notice) => (
            <li key={notice.notice_id} className="rounded-xl border p-3 text-sm">
              {NOTICE_TEXT[notice.kind]} · Turno {notice.turn}
              {notice.field === null || notice.field === undefined
                ? ''
                : ` · ${fieldLabel(notice.field)}`}
              {notice.role === null || notice.role === undefined ? '' : ` · rol ${notice.role}`}
              {notice.candidate_subject_ids?.map((id) => {
                const candidate = file.subjects.find((subject) => subject.subject_id === id);
                return (
                  <p key={id}>
                    {candidate === undefined
                      ? 'Sujeto no disponible'
                      : subjectLabel(candidate, file.subjects)}
                  </p>
                );
              })}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CaseMessages({ file }: { readonly file: CaseFile }): JSX.Element {
  return (
    <section aria-label="Mensajes del caso" className="space-y-2">
      <h2 className="text-lg font-semibold">Conversación del motor</h2>
      <ol className="space-y-2">
        {file.messages.map((message) => (
          <li
            key={message.message_id}
            className="whitespace-pre-wrap break-words rounded-xl border p-3"
          >
            <p className="text-xs text-neutral-500">
              {message.author} · {message.created_at}
            </p>
            {message.delivery_status === 'failed' ? (
              <p role="status" className="text-sm font-medium text-red-700">
                No enviado
              </p>
            ) : null}
            <p>
              {message.body_text ??
                (message.redactions.includes('unspecified')
                  ? 'Contenido omitido por dato sensible'
                  : 'Mensaje sin texto')}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function CaseActions({ file }: { readonly file: CaseFile }): JSX.Element {
  return (
    <section aria-label="Solicitudes de corrección" className="space-y-2">
      <h2 className="text-lg font-semibold">Solicitudes recientes</h2>
      <ul>
        {file.actions
          .filter(
            (action) =>
              action.kind === 'capture_field' ||
              action.kind === 'send_agent_message' ||
              action.kind === 'pause_assistant' ||
              action.kind === 'release_conversation',
          )
          .map((action) => (
            <li key={action.action_id} className="text-sm">
              {action.kind === 'capture_field' ? 'Corrección' : controlActionLabel(action.kind)}
              {' · '}
              {action.status === 'pending'
                ? 'En cola; sin aplicar'
                : action.status === 'done'
                  ? action.kind === 'send_agent_message'
                    ? 'Procesada por el motor; entrega por confirmar'
                    : 'Procesada por el motor'
                  : `Rechazada: ${action.reason === null ? 'sin motivo disponible' : REJECTION_TEXT[action.reason]}`}
              {' · '}
              {action.created_at}
            </li>
          ))}
      </ul>
    </section>
  );
}
