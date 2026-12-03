import type { CaseSubjectRow, CaptureCatalogField } from '@insurance-agent-platform/contracts';
import type { CaseFile } from '@/lib/engine-portal/case-file';
import { currentVersion } from '@/lib/engine-portal/correction';
import type { CorrectionTarget } from './case-correction';

/** Compatibility comes from catalog metadata, never a field's prefix or a historical label. */
export function availableCatalogFields(
  file: CaseFile,
  subject: CaseSubjectRow,
): readonly CaptureCatalogField[] {
  if (
    !file.catalog.ok ||
    !file.subjects.some(
      (row) => row.subject_id === subject.subject_id && row.subject_kind === subject.subject_kind,
    )
  )
    return [];
  const displayed = new Set([
    ...file.versions.filter((row) => row.subject_id === subject.subject_id).map((row) => row.field),
    ...(file.autoIntake.ok
      ? file.autoIntake.value.fields
          .filter((field) => field.subject_id === subject.subject_id)
          .map((field) => field.field)
      : []),
    ...file.pending
      .filter((profile) => profile.applies)
      .flatMap((profile) =>
        profile.fields
          .filter((row) => row.subject_id === subject.subject_id)
          .map((row) => row.field),
      ),
  ]);
  return file.catalog.value.fields.filter(
    (field) => field.subject === subject.subject_kind && !displayed.has(field.field),
  );
}
export function selectedCatalogTarget(
  file: CaseFile,
  subject: CaseSubjectRow,
  field: string,
): CorrectionTarget | null {
  if (
    file.status.consent_pending ||
    file.status.consent_refused ||
    !availableCatalogFields(file, subject).some((entry) => entry.field === field)
  )
    return null;
  return {
    conversationId: file.status.conversation_id,
    subjectId: subject.subject_id,
    field,
    version: currentVersion(file, { subjectId: subject.subject_id, field }),
  };
}
