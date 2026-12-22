import type { IneSide } from '@/lib/crm/document-extraction/ine-side';
import { parseNewClient, type NewClientDraft } from '@/lib/crm/new-client';
import type { SelectedDocument } from './use-document-reader';

export type IntakeStep = 'file' | 'match' | 'identity' | 'address' | 'vehicle' | 'review';

const STEP_TITLES: Readonly<Record<Exclude<IntakeStep, 'identity'>, string>> = {
  file: 'Sube la póliza',
  match: 'Confirma el cliente de la póliza',
  address: 'Agrega el domicilio',
  vehicle: 'Agrega los datos del auto',
  review: 'Revisa y confirma',
};

export function uploadedIneSides(files: readonly SelectedDocument[]): ReadonlySet<IneSide> {
  return new Set(files.flatMap((item) => (item.slot === 'ine' ? (item.sides ?? []) : [])));
}

/** The back of the INE is optional; a back without its front still waits for the front. */
export function incompleteIneBlocksStep(
  step: IntakeStep,
  files: readonly SelectedDocument[],
): boolean {
  const sides = uploadedIneSides(files);
  return (step === 'identity' || step === 'review') && sides.has('vuelta') && !sides.has('frente');
}

export function intakeStepTitle(
  step: IntakeStep,
  files: readonly SelectedDocument[],
  editorOpen: boolean,
): string {
  if (step !== 'identity') return STEP_TITLES[step];
  const sides = uploadedIneSides(files);
  if (sides.has('frente')) return 'Revisa los datos de la INE';
  if (sides.has('vuelta')) return 'Sube el frente de la INE';
  return editorOpen ? 'Completa los datos del cliente' : 'Sube foto de la INE';
}

export function intakeSteps(newPolicyHolder: boolean): readonly IntakeStep[] {
  return newPolicyHolder
    ? ['file', 'match', 'identity', 'address', 'vehicle', 'review']
    : ['file', 'match', 'review'];
}

export const ADDRESS_FIELDS = [
  'street',
  'ext_number',
  'int_number',
  'colony',
  'postal_code',
  'municipality',
  'state',
  'country',
] as const;

export function hasStepData(
  step: 'address' | 'vehicle' | 'file',
  draft: NewClientDraft,
  files: readonly SelectedDocument[],
): boolean {
  if (step === 'address') {
    return (
      ADDRESS_FIELDS.some((key) => (draft.person[key] ?? '').trim() !== '') ||
      files.some((file) => file.slot === 'domicilio')
    );
  }
  if (step === 'vehicle') {
    return (
      draft.policies.some((item) =>
        Object.values(item.vehicle).some((value) => value.trim() !== ''),
      ) || files.some((file) => file.slot === 'tarjeta' || file.slot === 'factura')
    );
  }
  return (
    draft.policies.some((item) =>
      Object.values(item.fields).some((value) => value.trim() !== ''),
    ) || files.some((file) => file.slot === 'poliza')
  );
}

function policyProblem(draft: NewClientDraft): string | undefined {
  const first = draft.policies[0]?.fields ?? {};
  if ((first['insurer'] ?? '').trim() === '') return 'Escribe la aseguradora de la póliza.';
  if ((first['policy_number'] ?? '').trim() === '') return 'Escribe el número de póliza.';
  return undefined;
}

export function stepProblem(step: IntakeStep, draft: NewClientDraft): string | undefined {
  if (step === 'file' || step === 'match') return undefined;
  if (step === 'review') {
    const problem = policyProblem(draft);
    if (problem !== undefined) return problem;
  }
  const candidate =
    step === 'identity'
      ? {
          ...draft,
          person: Object.fromEntries(
            Object.entries(draft.person).filter(
              ([key]) => !ADDRESS_FIELDS.some((field) => field === key),
            ),
          ),
          policies: [],
        }
      : step === 'address'
        ? { ...draft, policies: [] }
        : step === 'vehicle'
          ? {
              ...draft,
              policies: draft.policies.map((policy) => ({ fields: {}, vehicle: policy.vehicle })),
            }
          : draft;
  const parsed = parseNewClient(candidate);
  return parsed.ok ? undefined : parsed.error;
}
