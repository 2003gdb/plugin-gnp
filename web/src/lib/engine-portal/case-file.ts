import {
  agentNoticeRowSchema,
  caseFileFactRowSchema,
  caseFileFactVersionRowSchema,
  caseSubjectRowSchema,
  conversationMessageRowSchema,
  conversationPendingRowSchema,
  conversationStatusRowSchema,
  portalActionRowSchema,
  uuidSchema,
} from '@insurance-agent-platform/contracts';
import type {
  AgentNoticeRow,
  AutoIntakeAssessment,
  CaseFileFactRow,
  CaseFileFactVersionRow,
  CaseSubjectRow,
  ConversationMessageRow,
  ConversationPendingRow,
  ConversationStatusRow,
  PortalActionRow,
  CaptureCatalog,
} from '@insurance-agent-platform/contracts';
import type { PortalClient } from './client';
import type { PortalResult } from './result';

export interface CaseFile {
  readonly status: ConversationStatusRow;
  readonly subjects: readonly CaseSubjectRow[];
  readonly facts: readonly CaseFileFactRow[];
  readonly versions: readonly CaseFileFactVersionRow[];
  readonly pending: readonly ConversationPendingRow[];
  readonly notices: readonly AgentNoticeRow[];
  readonly messages: readonly ConversationMessageRow[];
  readonly actions: readonly PortalActionRow[];
  /** Missing metadata leaves the case readable; no editor may invent a field catalog. */
  readonly catalog: PortalResult<CaptureCatalog>;
  readonly autoIntake: PortalResult<AutoIntakeAssessment>;
}

/** Serializable case data and server-computed capabilities; never a session or bearer token. */
export interface CaseWorkspaceData {
  readonly file: CaseFile;
  readonly canEdit: boolean;
  readonly canControl: boolean;
}

export async function listCases(
  client: PortalClient,
  tenantId: string,
): Promise<PortalResult<readonly ConversationStatusRow[]>> {
  const result = await client.read({
    view: 'conversation_status',
    schema: conversationStatusRowSchema,
  });
  return result.ok && result.value.some((row) => row.tenant_id !== tenantId)
    ? { ok: false, error: 'invalid_data' }
    : result;
}

interface CaseKey {
  readonly tenantId: string;
  readonly conversationId: string;
}
type Sections = Omit<CaseFile, 'status' | 'catalog' | 'autoIntake'>;

/** Compare complete PostgreSQL fractions as well as the instant; JS Date alone drops microseconds. */
function instantKey(instant: string): string {
  const fraction = /\.(\d+)(?:Z|[+-]\d{2}:\d{2})$/u.exec(instant)?.[1] ?? '';
  return `${String(Math.floor(Date.parse(instant) / 1000))}:${fraction.padEnd(9, '0')}`;
}

function sameAssessment(
  assessment: AutoIntakeAssessment,
  status: ConversationStatusRow,
  sections: Sections,
): boolean {
  return (
    assessment.last_turn === status.last_turn &&
    instantKey(assessment.updated_at) === instantKey(status.updated_at) &&
    assessment.fields.every((field) =>
      field.subject_id === null
        ? field.subject_kind === null
        : sections.subjects.some(
            (subject) =>
              subject.subject_id === field.subject_id &&
              subject.subject_kind === field.subject_kind,
          ),
    )
  );
}

function assessmentIsStale(input: {
  readonly catalog: CaseFile['catalog'];
  readonly autoIntake: CaseFile['autoIntake'];
  readonly status: ConversationStatusRow;
  readonly sections: Sections;
}): boolean {
  if (!input.autoIntake.ok) return false;
  if (!sameAssessment(input.autoIntake.value, input.status, input.sections)) return true;
  return input.catalog.ok && input.autoIntake.value.spec_hash !== input.catalog.value.spec_hash;
}

async function readStatus(
  client: PortalClient,
  key: CaseKey,
): Promise<PortalResult<ConversationStatusRow>> {
  const result = await client.read({
    view: 'conversation_status',
    schema: conversationStatusRowSchema,
    conversationId: key.conversationId,
  });
  if (!result.ok) return result;
  if (result.value.length === 0) return { ok: false, error: 'not_found' };
  const [status] = result.value;
  if (
    result.value.length !== 1 ||
    status?.tenant_id !== key.tenantId ||
    status.conversation_id !== key.conversationId
  )
    return { ok: false, error: 'invalid_data' };
  return { ok: true, value: status };
}

async function readSections(
  client: PortalClient,
  conversationId: string,
): Promise<PortalResult<Sections>> {
  const query = { conversationId };
  const [subjects, facts, versions, pending, notices, messages, actions] = await Promise.all([
    client.read({ ...query, view: 'case_subjects', schema: caseSubjectRowSchema }),
    client.read({ ...query, view: 'case_file_facts', schema: caseFileFactRowSchema }),
    client.read({
      ...query,
      view: 'case_file_fact_versions',
      schema: caseFileFactVersionRowSchema,
    }),
    client.read({ ...query, view: 'conversation_pending', schema: conversationPendingRowSchema }),
    client.read({ ...query, view: 'agent_notices', schema: agentNoticeRowSchema }),
    client.read({ ...query, view: 'conversation_messages', schema: conversationMessageRowSchema }),
    client.read({ ...query, view: 'portal_actions', schema: portalActionRowSchema }),
  ]);
  if (!subjects.ok) return subjects;
  if (!facts.ok) return facts;
  if (!versions.ok) return versions;
  if (!pending.ok) return pending;
  if (!notices.ok) return notices;
  if (!messages.ok) return messages;
  if (!actions.ok) return actions;
  return {
    ok: true,
    value: {
      subjects: subjects.value,
      facts: facts.value,
      versions: versions.value,
      pending: pending.value,
      notices: notices.value,
      messages: messages.value,
      actions: actions.value,
    },
  };
}

function scoped(sections: Sections, key: CaseKey): boolean {
  const rows = [
    ...sections.subjects,
    ...sections.facts,
    ...sections.versions,
    ...sections.pending,
    ...sections.notices,
    ...sections.messages,
    ...sections.actions,
  ];
  return rows.every(
    (row) => row.tenant_id === key.tenantId && row.conversation_id === key.conversationId,
  );
}

function coherent(sections: Sections): boolean {
  const subjects = new Map(sections.subjects.map((row) => [row.subject_id, row.subject_kind]));
  if (subjects.size !== sections.subjects.length) return false;
  if (sections.versions.some((row) => subjects.get(row.subject_id) !== row.subject_kind))
    return false;
  const targets = sections.versions
    .filter((row) => row.is_current)
    .map((row) => `${row.subject_id}:${row.field}`);
  if (new Set(targets).size !== targets.length) return false;
  return sections.facts.every((fact) => {
    const current = sections.versions.filter(
      (row) => row.fact_id === fact.fact_id && row.is_current,
    );
    const [version] = current;
    return (
      current.length === 1 &&
      version !== undefined &&
      !version.is_retraction &&
      version.subject_id === fact.subject_id &&
      version.field === fact.field &&
      version.version === fact.version
    );
  });
}

export async function loadCaseFile(
  client: PortalClient,
  key: CaseKey,
): Promise<PortalResult<CaseFile>> {
  if (!uuidSchema.safeParse(key.conversationId).success) return { ok: false, error: 'not_found' };
  const initial = await readStatus(client, key);
  if (!initial.ok) return initial;
  const sections = await readSections(client, key.conversationId);
  if (!sections.ok) return sections;
  const [catalog, autoIntake] = await Promise.all([
    client.catalog(),
    client.autoIntake(key.conversationId),
  ]);
  // Deliberately after all pages, not in their Promise.all: bracket the entire read with status.
  const latest = await readStatus(client, key);
  if (!latest.ok) return latest;
  if (!scoped(sections.value, key) || !coherent(sections.value))
    return { ok: false, error: 'invalid_data' };
  if (
    latest.value.updated_at !== initial.value.updated_at ||
    latest.value.last_turn !== initial.value.last_turn
  )
    return { ok: false, error: 'stale' };
  if (assessmentIsStale({ catalog, autoIntake, status: latest.value, sections: sections.value }))
    return { ok: false, error: 'stale' };
  return { ok: true, value: { status: latest.value, ...sections.value, catalog, autoIntake } };
}
