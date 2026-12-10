import type { JSX } from 'react';
import type { AutoIntakeAssessment } from '@insurance-agent-platform/contracts';
import type { CaseFile } from '@/lib/engine-portal/case-file';
import { ISSUE_TEXT } from '@/lib/engine-portal/result';
import { fieldLabel, subjectLabel } from './case-file-values';

const STATE: Readonly<Record<AutoIntakeAssessment['state'], string>> = {
  DATA_PENDING: 'Datos por completar',
  HUMAN_REVIEW: 'Revisión humana requerida',
  READY_FOR_REVIEW: 'Datos comunes preparados para revisión',
};
const REASON: Readonly<Record<AutoIntakeAssessment['fields'][number]['reason'], string>> = {
  missing_value: 'Pendiente de captura',
  missing_subject: 'Falta identificar a la persona o vehículo',
  unknown: 'No sabe; requiere revisión',
  refused: 'Prefirió no responder; requiere revisión',
  not_applicable: 'Declarado no aplicable',
  conflict: 'Hay datos en conflicto',
  pending_human: 'Pendiente de revisión humana',
  invalid_value: 'El formato requiere revisión',
};

/** The backend assesses every condition and status. This is only its human-readable projection. */
export function CommonAutoIntake({ file }: { readonly file: CaseFile }): JSX.Element {
  const common = file.autoIntake;
  return (
    <section aria-label="Datos comunes de auto" className="space-y-3 rounded-2xl border p-5">
      <h2 className="text-lg font-semibold">Datos comunes de auto</h2>
      <p className="text-sm text-neutral-600">
        Preparación del expediente para revisión. La cotización y sus requisitos dependen de cada
        aseguradora.
      </p>
      {!common.ok ? (
        <p role="status">La evaluación común no está disponible. {ISSUE_TEXT[common.error]}</p>
      ) : (
        <>
          <p className="font-medium">
            {STATE[common.value.state]} · Turno {common.value.last_turn}
          </p>
          <ul className="space-y-2 text-sm">
            {common.value.fields.map((field, index) => {
              const subject = file.subjects.find((entry) => entry.subject_id === field.subject_id);
              return (
                <li key={`${field.field}:${field.subject_id ?? field.role ?? ''}:${String(index)}`}>
                  {fieldLabel(field.field)}
                  {' · '}
                  {subject === undefined
                    ? (field.role ?? 'Sujeto por identificar')
                    : subjectLabel(subject, file.subjects)}
                  {' · '}
                  {field.required ? 'Requerido' : 'Opcional'}
                  {' · '}
                  {REASON[field.reason]}
                </li>
              );
            })}
          </ul>
          <p className="text-sm">
            Captura o corrige cada dato en su sujeto, en la sección del expediente.
          </p>
        </>
      )}
    </section>
  );
}
