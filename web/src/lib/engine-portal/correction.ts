import { captureFieldSchema, portalActionRowSchema } from '@insurance-agent-platform/contracts';
import type {
  ActionAccepted,
  CaptureCatalog,
  PortalAction,
} from '@insurance-agent-platform/contracts';
import { loadCaseFile } from './case-file';
import type { CaseFile } from './case-file';
import type { PortalClient } from './client';
import type { PortalIssue, PortalResult } from './result';
import { catalogInput } from './catalog-values';

/** The read version includes a retraction. Never infer it from the current-values view alone. */
export function currentVersion(
  file: CaseFile,
  target: { readonly subjectId: string; readonly field: string },
): number {
  const versions = file.versions.filter(
    (row) => row.subject_id === target.subjectId && row.field === target.field && row.is_current,
  );
  return versions.length === 0 ? 0 : Math.max(...versions.map((row) => row.version));
}

/** Re-read authorization context, subject and version; never rebase the browser's stale edit. */
function fieldInCase(
  file: CaseFile,
  target: { readonly field: string; readonly subject: CaseFile['subjects'][number] },
): boolean {
  return (
    (file.catalog.ok &&
      file.catalog.value.fields.some(
        (metadata) =>
          metadata.field === target.field && metadata.subject === target.subject.subject_kind,
      )) ||
    file.versions.some(
      (row) => row.field === target.field && row.subject_id === target.subject.subject_id,
    ) ||
    file.pending.some(
      (profile) =>
        profile.applies &&
        profile.fields.some(
          (field) => field.field === target.field && field.subject_id === target.subject.subject_id,
        ),
    )
  );
}

type CaptureAction = Extract<PortalAction, { kind: 'capture_field' }>;
function editionIssue(file: CaseFile): PortalIssue | undefined {
  if (file.status.consent_refused) return 'consent_refused';
  if (file.status.consent_pending) return 'consent_pending';
  return file.catalog.ok ? undefined : file.catalog.error;
}
function validCatalogValue(catalog: CaptureCatalog, action: CaptureAction): boolean {
  if (action.value === undefined) return true;
  const metadata = catalog.fields.find((field) => field.field === action.field);
  const parsed = catalogInput(metadata, action.value);
  return parsed.ok && parsed.value === action.value;
}
function targetIssue(file: CaseFile, action: CaptureAction): PortalIssue | undefined {
  const subject = file.subjects.find((row) => row.subject_id === action.subject_id);
  if (subject === undefined) return 'unknown_subject';
  if (!fieldInCase(file, { field: action.field, subject })) return 'invalid_data';
  return currentVersion(file, { subjectId: subject.subject_id, field: action.field }) ===
    action.expected_version
    ? undefined
    : 'version_conflict';
}

export async function correctCaseField(
  client: PortalClient,
  tenantId: string,
  raw: unknown,
): Promise<PortalResult<ActionAccepted>> {
  const parsed = captureFieldSchema.safeParse(raw);
  if (!parsed.success || parsed.data.subject_id === undefined)
    return { ok: false, error: 'invalid_data' };
  const action = parsed.data;
  const file = await loadCaseFile(client, { tenantId, conversationId: action.conversation_id });
  if (!file.ok) return file;
  const issue = editionIssue(file.value);
  if (issue !== undefined) return { ok: false, error: issue };
  if (!file.value.catalog.ok) return file.value.catalog;
  // An earlier POST may have committed despite a lost response. Let the backend compare its exact
  // idempotent body before the now-newer fact version would make a local preflight reject the retry.
  if (
    file.value.actions.some(
      (row) => row.action_id === action.action_id && row.kind === 'capture_field',
    )
  )
    return client.capture(action);
  if (!validCatalogValue(file.value.catalog.value, action))
    return { ok: false, error: 'invalid_data' };
  const invalidTarget = targetIssue(file.value, action);
  if (invalidTarget !== undefined) return { ok: false, error: invalidTarget };
  return client.capture(action);
}

/** Pending is queued, not saved. Polling reads the backend's result and keeps rejections explicit. */
export async function inspectCaseAction(
  client: PortalClient,
  input: { readonly tenantId: string; readonly conversationId: string; readonly actionId: string },
): Promise<PortalResult<ActionAccepted>> {
  const read = await client.read({
    view: 'portal_actions',
    schema: portalActionRowSchema,
    conversationId: input.conversationId,
    actionId: input.actionId,
  });
  if (!read.ok) return read;
  const [row] = read.value;
  if (read.value.length !== 1 || row === undefined) return { ok: false, error: 'not_found' };
  if (
    row.tenant_id !== input.tenantId ||
    row.conversation_id !== input.conversationId ||
    row.action_id !== input.actionId ||
    row.kind !== 'capture_field'
  )
    return { ok: false, error: 'invalid_data' };
  if (row.status === 'rejected') {
    return row.reason === null
      ? { ok: false, error: 'invalid_data' }
      : { ok: true, value: { action_id: row.action_id, status: 'rejected', reason: row.reason } };
  }
  return { ok: true, value: { action_id: row.action_id, status: row.status } };
}
