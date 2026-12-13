// The owner's "Preguntas para perfil del cliente" (2026-12-10), asked in Perfil after business and job.
// Same values as the checks of migration 20261210183009. Economic dependents are relatives in Familia
// marked "¿Depende económicamente?", so their ages live there.
import type { FieldDef } from './portfolio-field-types';

export const INCOME_RANGES = [
  ['10_20', '$10,000 a $20,000'],
  ['20_40', '$20,000 a $40,000'],
  ['mas_40', 'Más de $40,000'],
] as const;

// Asked right after Edad (Carlos, 2026-12-10). Same values as migration 20261210220000.
const MARITAL_STATUS = [
  ['soltero', 'Soltero(a)'],
  ['casado', 'Casado(a)'],
  ['union_libre', 'Unión libre'],
  ['separado', 'Separado(a)'],
  ['divorciado', 'Divorciado(a)'],
  ['viudo', 'Viudo(a)'],
] as const;

const MEDICAL_SERVICES = [
  ['imss', 'IMSS'],
  ['issste', 'ISSSTE'],
  ['otro', 'Otro'],
] as const;

const RETIREMENT = [
  ['ley_73', 'Ley 73'],
  ['decimo_transitorio', 'Décimo transitorio'],
  ['afore', 'Cuenta individual (Afore)'],
  ['otro', 'Otro'],
] as const;

const YES_NO = [
  ['true', 'Sí'],
  ['false', 'No'],
] as const;

const question = (
  field: string,
  label: string,
  shape: Pick<FieldDef, 'kind' | 'max' | 'options'>,
): FieldDef => ({ entity: 'contact', section: 'Perfil', field, label, ...shape });

export const PROFILE_QUESTIONS: readonly FieldDef[] = [
  question('age', 'Edad', { kind: 'number' }),
  question('marital_status', 'Estado civil', { kind: 'select', options: MARITAL_STATUS }),
  question('income_range', 'Ingresos', { kind: 'select', options: INCOME_RANGES }),
  question('conditions', 'Padecimientos o cirugías', { kind: 'bool', options: YES_NO }),
  question('conditions_status', 'Estado actual', { kind: 'text', max: 500 }),
  question('medical_service', 'Servicio médico', { kind: 'select', options: MEDICAL_SERVICES }),
  question('medical_service_other', '¿Cuál?', { kind: 'text', max: 120 }),
  question('retirement', 'Retiro', { kind: 'select', options: RETIREMENT }),
  question('retirement_other', '¿Cuál?', { kind: 'text', max: 120 }),
];

/** Follow-up answers ("Estado actual", "¿Cuál?") show only when the answer before asks for them. */
const FOLLOW_UPS: Readonly<Record<string, (row: Readonly<Record<string, unknown>>) => boolean>> = {
  conditions_status: (row) => row['conditions'] === true,
  pep_agency: (row) => row['pep'] === true,
  pep_role: (row) => row['pep'] === true,
  medical_service_other: (row) => row['medical_service'] === 'otro',
  retirement_other: (row) => row['retirement'] === 'otro',
};

export const profileFieldShown = (field: string, row: Readonly<Record<string, unknown>>): boolean =>
  FOLLOW_UPS[field]?.(row) ?? true;
