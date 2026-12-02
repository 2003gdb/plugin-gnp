// People, cars and policies as the client panel shows and edits them. Shared by the screen and the
// server: the server validates every edit against FIELDS, the database only accepts the same columns.
import type { Json } from '@/types/database';

export type Entity = 'contact' | 'vehicle' | 'policy';
type Kind = 'text' | 'date' | 'number' | 'bool' | 'select';
type Row = readonly [
  string,
  string,
  Kind,
  (number | undefined)?,
  (readonly (readonly [string, string])[] | undefined)?,
];

export interface FieldDef {
  readonly entity: Entity;
  readonly field: string;
  readonly label: string;
  readonly kind: Kind;
  readonly max?: number | undefined;
  readonly options?: readonly (readonly [string, string])[] | undefined;
  readonly section: string;
}

const yesNo = [
  ['true', 'Sí'],
  ['false', 'No'],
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
  ...contact('Persona', [
    ['first_names', 'Nombre(s)', 'text', 120],
    ['last_name_1', 'Primer apellido', 'text', 80],
    ['last_name_2', 'Segundo apellido', 'text', 80],
    ['rfc', 'RFC', 'text', 13],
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
    ['gnp_catalog_key', 'Clave GNP', 'text', 40],
    ['insured', '¿Sigue asegurado?', 'bool', undefined, yesNo],
  ]),
  ...policy('Póliza', [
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
    ['observations', 'Observaciones', 'text', 2000],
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

/** The typed value to store, or an error text. An empty input clears the field. */
export function parseFieldValue(
  def: FieldDef,
  raw: string,
): { ok: true; value: Json } | { ok: false; error: string } {
  const v = raw.trim();
  if (v === '') return { ok: true, value: null };
  switch (def.kind) {
    case 'text':
      return v.length <= (def.max ?? 200)
        ? {
            ok: true,
            value:
              def.field === 'rfc' || def.field === 'vin' || def.field === 'plates'
                ? v.toUpperCase()
                : v,
          }
        : { ok: false, error: 'Demasiado largo.' };
    case 'date':
      return /^\d{4}-\d{2}-\d{2}$/u.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))
        ? { ok: true, value: v }
        : { ok: false, error: 'Fecha no válida.' };
    case 'number': {
      const n = Number(v.replace(/[$,\s]/gu, ''));
      return Number.isFinite(n)
        ? { ok: true, value: n }
        : { ok: false, error: 'Número no válido.' };
    }
    case 'bool':
      return v === 'true' || v === 'false'
        ? { ok: true, value: v === 'true' }
        : { ok: false, error: 'Elige sí o no.' };
    case 'select':
      return def.options?.some(([o]) => o === v) === true
        ? { ok: true, value: v }
        : { ok: false, error: 'Opción no válida.' };
  }
}

/** How a stored value reads on screen. */
export function showValue(def: FieldDef, value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  if (def.kind === 'bool') return value === true ? 'Sí' : 'No';
  if (def.kind === 'select')
    return def.options?.find(([o]) => o === value)?.[1] ?? (typeof value === 'string' ? value : '');
  if (
    def.kind === 'number' &&
    typeof value === 'number' &&
    def.section === 'Pagos' &&
    def.field !== 'payments_count'
  )
    return value.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
  return typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : JSON.stringify(value);
}
