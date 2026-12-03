import type { FieldDef } from './portfolio-fields';

export const QUOTE_STATUSES = [
  ['cotizando', 'Cotizando'],
  ['cotizada', 'Cotizada'],
  ['ganada', 'Ganada'],
  ['perdida', 'Perdida'],
] as const;

const fields = [
  { field: 'vehicle_id', label: 'Auto', kind: 'text', max: 36 },
  { field: 'status', label: 'Estado de cotización', kind: 'select', options: QUOTE_STATUSES },
  { field: 'insurer', label: 'Aseguradora', kind: 'text', max: 60 },
  { field: 'package', label: 'Paquete', kind: 'text', max: 120 },
  { field: 'payment_frequency', label: 'Forma de pago', kind: 'text', max: 40 },
  { field: 'total_premium', label: 'Prima total', kind: 'number' },
  { field: 'start_on', label: 'Inicio de vigencia', kind: 'date' },
  { field: 'notes', label: 'Notas', kind: 'text', max: 2000 },
] as const;

export const QUOTE_FIELDS = fields.map((field) => ({
  ...field,
  entity: 'quote' as const,
  section: 'Cotizaciones',
})) satisfies readonly FieldDef[];
