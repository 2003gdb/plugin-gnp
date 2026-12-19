// People, cars and policies as the client panel shows and edits them. Shared by the screen and the
// server: the server validates every edit against FIELDS, the database only accepts the same columns.
import type { Json } from '@/types/database';
import { CURP_SHAPE } from './document-extraction/text';
import { PROFILE_QUESTIONS } from './profile-questions';
import type { Entity, FieldDef, FieldKind } from './portfolio-field-types';
export type { Entity, FieldDef } from './portfolio-field-types';

type Row = readonly [
  string,
  string,
  FieldKind,
  (number | undefined)?,
  (readonly (readonly [string, string])[] | undefined)?,
];

const yesNo = [
  ['true', 'Sí'],
  ['false', 'No'],
] as const;

/** Insurance lines a policy can belong to; matches contacts.lines and policies_line_check. */
export const POLICY_LINES = [
  ['autos', 'Autos'],
  ['vida', 'Vida'],
  ['gastos_medicos', 'Gastos médicos'],
  ['hogar', 'Hogar'],
  ['danos', 'Daños'],
  ['otro', 'Otro'],
] as const;

/**
 * Why a policy was cancelled (owner, 2026-12-15); matches policies_cancel_cause_check. Finanzas
 * discounts commission only for a_peticion and aseguradora (see lib/finance/clawback.ts).
 */
export const CANCEL_CAUSES = [
  ['falta_pago', 'Falta de pago'],
  ['a_peticion', 'A petición del cliente (incluye venta del auto)'],
  ['perdida_total', 'Pérdida total o robo'],
  ['sustitucion', 'Sustitución por otra póliza'],
  ['aseguradora', 'La canceló la aseguradora'],
] as const;

/** A relative's tie to the group's main person. */
export const RELATIONSHIPS = [
  ['pareja', 'Esposa(o)'],
  ['hijo', 'Hijo(a)'],
  ['otro', 'Otro'],
] as const;

const contact = (section: string, rows: Row[]) =>
  rows.map(([field, label, kind, max, options]): FieldDef => ({
    entity: 'contact',
    section,
    field,
    label,
    kind,
    max,
    options,
  }));
const vehicle = (rows: Row[]) =>
  rows.map(([field, label, kind, max, options]): FieldDef => ({
    entity: 'vehicle',
    section: 'Carro',
    field,
    label,
    kind,
    max,
    options,
  }));
const policy = (section: string, rows: Row[]) =>
  rows.map(([field, label, kind, max, options]): FieldDef => ({
    entity: 'policy',
    section,
    field,
    label,
    kind,
    max,
    options,
  }));

export const FIELDS: readonly FieldDef[] = [
  ...contact('Perfil', [
    ['business', 'Negocio', 'text', 200],
    ['occupation', 'Trabajo', 'text', 200],
    ['notes', 'Notas', 'text', 5000],
  ]),
  ...PROFILE_QUESTIONS,
  // A relative in Perfil → Familia: little is asked, mostly with one click.
  ...contact('Familia', [
    ['name', 'Nombre', 'text', 80],
    ['relationship', 'Parentesco', 'select', undefined, RELATIONSHIPS],
    ['age', 'Edad', 'number'],
    ['drives', '¿Maneja?', 'bool', undefined, yesNo],
    ['other_insurance', '¿Seguro con otra?', 'bool', undefined, yesNo],
    ['other_insurer', '¿Con cuál?', 'text', 60],
    ['direct_contact', 'César la contacta', 'bool', undefined, yesNo],
    ['economic_dependent', '¿Depende económicamente?', 'bool', undefined, yesNo],
  ]),
  ...contact('Persona', [
    ['first_names', 'Nombre(s)', 'text', 120],
    ['last_name_1', 'Apellido paterno', 'text', 80],
    ['last_name_2', 'Apellido materno', 'text', 80],
    ['rfc', 'RFC', 'text', 13],
    ['curp', 'CURP', 'text', 18],
    [
      'person_type',
      'Tipo de persona',
      'select',
      undefined,
      [
        ['fisica', 'Física'],
        ['moral', 'Moral'],
      ],
    ],
    ['birth_date', 'Fecha de nacimiento', 'date'],
    [
      'gender',
      'Género',
      'select',
      undefined,
      [
        ['femenino', 'Femenino'],
        ['masculino', 'Masculino'],
      ],
    ],
    ['nationality', 'Nacionalidad', 'text', 60],
    ['birth_country', 'País de nacimiento', 'text', 60],
    ['email', 'Correo', 'text', 254],
    ['phone', 'Teléfono', 'text', 20],
    [
      'phone_type',
      'Tipo de teléfono',
      'select',
      undefined,
      [
        ['celular', 'Celular'],
        ['particular', 'Particular'],
        ['laboral', 'Laboral'],
        ['fax', 'Fax'],
        ['nextel', 'Nextel'],
      ],
    ],
    ['pep', '¿Cargo en gobierno el último año?', 'bool', undefined, yesNo],
    ['pep_agency', 'Dependencia', 'text', 200],
    ['pep_role', 'Cargo', 'text', 200],
  ]),
  ...contact('Persona moral', [
    ['business_name', 'Razón social', 'text', 200],
    ['incorporation_date', 'Fecha de constitución', 'date'],
    ['mercantile_folio', 'Folio mercantil', 'text', 60],
  ]),
  ...contact('Domicilio', [
    [
      'address_type',
      'Tipo de domicilio',
      'select',
      undefined,
      [
        ['casa', 'Casa'],
        ['oficina', 'Oficina'],
        ['fiscal', 'Fiscal'],
        ['apartado_postal', 'Apartado postal'],
      ],
    ],
    ['street', 'Calle', 'text', 200],
    ['ext_number', 'Número exterior', 'text', 20],
    ['int_number', 'Número interior', 'text', 20],
    ['colony', 'Colonia', 'text', 120],
    ['postal_code', 'Código postal', 'text', 10],
    ['municipality', 'Municipio / alcaldía', 'text', 120],
    ['state', 'Estado', 'text', 60],
    ['country', 'País', 'text', 60],
  ]),
  ...contact('Datos fiscales', [
    ['fiscal_name', 'Nombre / razón social (SAT)', 'text', 200],
    ['fiscal_regime', 'Régimen fiscal', 'text', 120],
    ['fiscal_address_same', '¿Domicilio fiscal igual al particular?', 'bool', undefined, yesNo],
  ]),
  ...vehicle([
    ['vin', 'Número de serie', 'text', 30],
    ['plates', 'Placas', 'text', 15],
    ['engine_number', 'Número de motor', 'text', 40],
    ['version', 'Versión', 'text', 120],
    ['brand', 'Marca', 'text', 60],
    ['sub_brand', 'Submarca', 'text', 80],
    ['description', 'Descripción', 'text', 200],
    ['model_year', 'Modelo (año)', 'number'],
    [
      'vehicle_type',
      'Tipo de vehículo',
      'select',
      undefined,
      [
        ['automovil', 'Automóvil'],
        ['camion_1_5', 'Camión hasta 1.5 t'],
        ['camion_3_5', 'Camión hasta 3.5 t'],
        ['motocicleta', 'Motocicleta'],
      ],
    ],
    [
      'origin',
      'Procedencia',
      'select',
      undefined,
      [
        ['residentes', 'Vehículos residentes'],
        ['importados', 'Importados'],
        ['legalizados', 'Legalizados'],
        ['fronterizos', 'Fronterizos'],
        ['antiguos', 'Antiguos'],
        ['blindados', 'Blindados'],
        ['clasicos', 'Clásicos'],
        ['extranjeros', 'Extranjeros con estancia en México'],
      ],
    ],
    ['use', 'Uso', 'text', 60],
    ['circulation_state', 'Estado donde circula', 'text', 60],
    ['verification_due_on', 'Próxima verificación', 'date'],
    ['gnp_catalog_key', 'Clave GNP', 'text', 40],
    ['insured', '¿Sigue asegurado?', 'bool', undefined, yesNo],
  ]),
  ...policy('Póliza', [
    ['line', 'Ramo', 'select', undefined, POLICY_LINES],
    ['insurer', 'Aseguradora', 'text', 60],
    ['policy_number', 'Número de póliza', 'text', 60],
    ['previous_policy_number', 'Póliza anterior', 'text', 60],
    ['issued_on', 'Emisión', 'date'],
    ['start_on', 'Inicio de vigencia', 'date'],
    ['end_on', 'Fin de vigencia', 'date'],
    ['new_or_renewal', 'Nueva / renovación', 'text', 40],
    ['business_name', 'Nombre de negocio (GNP)', 'text', 120],
    ['product', 'Producto', 'text', 120],
    ['package', 'Paquete', 'text', 120],
    ['indemnity_type', 'Forma de indemnización', 'text', 60],
    ['beneficiary_clause', 'Beneficiario preferente', 'text', 2000],
    ['special_authorization', '¿Autorización especial?', 'bool', undefined, yesNo],
    ['cancelled', '¿Cancelada?', 'bool', undefined, yesNo],
    ['cancel_cause', 'Causa de cancelación', 'select', undefined, CANCEL_CAUSES],
    ['observations', 'Observaciones', 'text', 5000],
  ]),
  ...policy('Pagos', [
    ['payment_channel', 'Vía de pago', 'text', 60],
    ['payment_frequency', 'Forma de pago', 'text', 40],
    ['payments_count', 'Número de pagos', 'number'],
    ['net_premium', 'Prima neta', 'number'],
    ['policy_fee', 'Derecho de póliza (gastos)', 'number'],
    ['installment_surcharge', 'Recargo por pago fraccionado', 'number'],
    ['tax', 'IVA', 'number'],
    ['total_premium', 'Prima total', 'number'],
    ['commission', 'Comisión', 'number'],
    ['commission_paid', 'Pago de comisión', 'text', 60],
    ['payment_status', 'Estatus del pago', 'text', 60],
    ['payment_date', 'Fecha de pago', 'date'],
  ]),
];

export const fieldDef = (entity: Entity, field: string): FieldDef | undefined =>
  FIELDS.find((f) => f.entity === entity && f.field === field);

/** Fields César's Excel does not have: the client card shows them only after "⋯". */
const MORE = new Set([
  ...[
    'person_type',
    'birth_date',
    'gender',
    'nationality',
    'birth_country',
    'phone_type',
    'pep',
    'pep_agency',
    'pep_role',
    'business_name',
    'incorporation_date',
    'mercantile_folio',
    'address_type',
    'ext_number',
    'int_number',
    'state',
    'country',
    'fiscal_name',
    'fiscal_regime',
    'fiscal_address_same',
  ].map((f) => `contact.${f}`),
  ...['sub_brand', 'vehicle_type', 'origin', 'gnp_catalog_key', 'insured'].map(
    (f) => `vehicle.${f}`,
  ),
  ...[
    'business_name',
    'indemnity_type',
    'beneficiary_clause',
    'special_authorization',
    'payment_channel',
  ].map((f) => `policy.${f}`),
]);
export const isMore = (def: FieldDef): boolean => MORE.has(`${def.entity}.${def.field}`);

/** Long free text: a box that grows with the text. */
const LONG = new Set(['policy.observations', 'policy.beneficiary_clause', 'contact.notes']);
export const isLong = (def: FieldDef): boolean => LONG.has(`${def.entity}.${def.field}`);

/** Free text the agent writes at length: the box starts tall, like the client's notes. */
const TALL = new Set(['policy.observations']);
export const isTall = (def: FieldDef): boolean => TALL.has(`${def.entity}.${def.field}`);

/** Counts: whole numbers only. */
const INTEGER = new Set(['model_year', 'payments_count', 'age']);

/** The range each number column accepts (its check constraint, or numeric(12, 2) for amounts). */
const RANGES = new Map<string, readonly [number, number]>([
  ['model_year', [1900, 2100]],
  ['payments_count', [0, 120]],
  ['age', [0, 120]],
]);
const MONEY_LIMIT = 9_999_999_999.99;

/**
 * Columns that cannot be empty in the database (not null): editing one to "—" or a blank would be
 * refused with code 23502, so the panel offers no blank choice and the server asks for a value.
 */
const REQUIRED = new Set([
  'contact.name',
  'contact.direct_contact',
  'vehicle.origin',
  'vehicle.insured',
  'policy.insurer',
  'policy.cancelled',
]);
export const isRequired = (def: FieldDef): boolean => REQUIRED.has(`${def.entity}.${def.field}`);

/** Why an edit that would empty a required column is refused, or undefined when it may go on. */
export function requiredError(def: FieldDef, raw: string): string | undefined {
  if (!isRequired(def) || raw.trim() !== '') return undefined;
  if (def.kind === 'bool') return 'Elige sí o no.';
  if (def.kind === 'select') return 'Elige una opción.';
  return 'Este dato no puede quedar vacío.';
}

type Parsed = { ok: true; value: Json } | { ok: false; error: string };

/** Stored in capitals, however the user types them. */
const UPPER = new Set(['rfc', 'curp', 'vin', 'plates']);

function parseText(def: FieldDef, v: string): Parsed {
  if (v.length > (def.max ?? 200)) return { ok: false, error: 'Demasiado largo.' };
  const value = UPPER.has(def.field) ? v.toUpperCase() : v;
  if (def.field === 'curp' && !CURP_SHAPE.test(value))
    return { ok: false, error: 'CURP no válida: son 18 letras y números.' };
  return { ok: true, value };
}

const PARSERS: Record<FieldKind, (def: FieldDef, v: string) => Parsed> = {
  text: parseText,
  date: (_def, v) =>
    /^\d{4}-\d{2}-\d{2}$/u.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))
      ? { ok: true, value: v }
      : { ok: false, error: 'Fecha no válida.' },
  number: (def, v) => {
    const n = Number(v.replace(/[$,\s]/gu, ''));
    if (!Number.isFinite(n)) return { ok: false, error: 'Número no válido.' };
    if (INTEGER.has(def.field) && !Number.isInteger(n))
      return { ok: false, error: 'Escribe un número entero.' };
    const range = RANGES.get(def.field);
    if (range !== undefined && (n < range[0] || n > range[1]))
      return {
        ok: false,
        error: `Escribe un número entre ${String(range[0])} y ${String(range[1])}.`,
      };
    if (range === undefined && Math.abs(n) > MONEY_LIMIT)
      return { ok: false, error: 'Número demasiado grande.' };
    return { ok: true, value: n };
  },
  bool: (_def, v) =>
    v === 'true' || v === 'false'
      ? { ok: true, value: v === 'true' }
      : { ok: false, error: 'Elige sí o no.' },
  select: (def, v) =>
    def.options?.some(([o]) => o === v) === true
      ? { ok: true, value: v }
      : { ok: false, error: 'Opción no válida.' },
};

/** The typed value to store, or an error text. An empty input clears the field. */
export function parseFieldValue(def: FieldDef, raw: string): Parsed {
  const v = raw.trim();
  return v === '' ? { ok: true, value: null } : PARSERS[def.kind](def, v);
}

export const isMoney = (def: FieldDef): boolean =>
  def.kind === 'number' && def.section === 'Pagos' && def.field !== 'payments_count';

function optionLabel(def: FieldDef, value: unknown): string {
  const label = def.options?.find(([o]) => o === value)?.[1];
  if (label !== undefined) return label;
  return typeof value === 'string' ? value : '';
}

const isEmpty = (value: unknown): boolean => value === null || value === undefined || value === '';

/** How a stored value reads on screen. */
export function showValue(def: FieldDef, value: unknown): string {
  if (isEmpty(value)) return '';
  if (def.kind === 'bool') return value === true ? 'Sí' : 'No';
  if (def.kind === 'select') return optionLabel(def, value);
  if (typeof value === 'number' && isMoney(def))
    return value.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
  return typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : JSON.stringify(value);
}
