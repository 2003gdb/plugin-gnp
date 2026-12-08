// From the agent's Excel to people, cars and policies (docs/portal/crm-groups-cars-policies.md). Pure:
// the payload goes to public.import_portfolio, which writes it in one transaction. Every cell of every row
// lands in a field or in the policy's "Más datos" (extra), and the whole row stays in the policy's source.
import type { Json } from '../../types/database.ts';
import type { ContactDraft } from './build.ts';
import { insurerOf } from './build.ts';
import { K, fullName, get, rowNotes } from './checks.ts';
import {
  cellAt,
  date,
  fromRfc,
  integer,
  looksLikeName,
  money,
  nameBag,
  postalCode,
  text,
  type Read,
} from './portfolio-values.ts';
import type { SourceRow } from './sheet.ts';

type Role = 'contratante' | 'conductor' | 'asegurado';
type Fields = Record<string, Json>;

/** What public.import_portfolio reads. Plain JSON, so it goes to the database as it is. */
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- a type alias is assignable to Json, an interface is not
export type PortfolioPayload = {
  batch: string;
  contacts_batch: string;
  /** Imported contacts to complete. */
  people: { key: string; fields: Fields }[];
  new_people: { ref: string; name: string }[];
  groups: { member: string; main: string }[];
  drop_contacts: string[];
  vehicles: { ref: string; owner: string | null; fields: Fields }[];
  policies: {
    ref: string;
    vehicle: string | null;
    fields: Fields;
    people: { person: string; role: Role }[];
  }[];
};

export interface PortfolioCounts {
  readonly cells: number;
  readonly cellsInFields: number;
  readonly cellsInExtra: number;
  readonly unreadable: number;
}

const where = (r: SourceRow): string => `${r.sheet}!${String(r.row)}`;

/** Takes cells out of a row as they are used; what is left over is the row's "Más datos". */
class RowReader {
  private readonly used = new Set<string>();
  readonly notes: string[] = [];
  unreadable = 0;
  readonly row: SourceRow;
  constructor(row: SourceRow) {
    this.row = row;
  }

  raw(header: string): string {
    return cellAt(this.row, header)?.value ?? '';
  }

  /** Reads a cell; on success it counts as used, otherwise it stays in extra with a note. */
  take<T>(header: string, read: (raw: string) => Read<T>): T | null {
    const cell = cellAt(this.row, header);
    if (cell === undefined) return null;
    const out = read(cell.value);
    if (!out.ok) {
      this.unreadable += 1;
      this.notes.push(`${cell.title}: no se pudo leer, quedó como texto en "Más datos"`);
      return null;
    }
    this.used.add(cell.key);
    return out.value;
  }

  use(header: string): void {
    const cell = cellAt(this.row, header);
    if (cell !== undefined) this.used.add(cell.key);
  }

  extra(): Record<string, string> {
    return Object.fromEntries(
      this.row.cells.filter((c) => !this.used.has(c.key)).map((c) => [c.title, c.value]),
    );
  }

  usedCount(): number {
    return this.row.cells.filter((c) => this.used.has(c.key)).length;
  }
}

const t = (max: number) => (raw: string) => text(raw, max);
const upper = (max: number) => (raw: string) => text(raw.toUpperCase().replace(/\s+/gu, ''), max);

const LINE_MAP: Readonly<Record<string, string>> = {
  AUTO: 'autos',
  AUTOS: 'autos',
  AUTOMOVIL: 'autos',
  AUTOMOVILES: 'autos',
  VIDA: 'vida',
  GMM: 'gastos_medicos',
  'GASTOS MEDICOS': 'gastos_medicos',
  'GASTOS MEDICOS MAYORES': 'gastos_medicos',
  HOGAR: 'hogar',
  CASA: 'hogar',
  DANOS: 'danos',
  OTRO: 'otro',
};

function policyLine(raw: string): Read<string> {
  const key = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/gu, '')
    .trim()
    .toUpperCase()
    .replace(/\s+/gu, ' ');
  if (key === '') return { ok: true, value: null };
  const mapped = LINE_MAP[key];
  return mapped === undefined ? { ok: false } : { ok: true, value: mapped };
}

const VEHICLE_DATA_FIELDS = [
  'vin',
  'plates',
  'engine_number',
  'brand',
  'description',
  'model_year',
  'use',
  'circulation_state',
] as const;

function hasVehicleData(fields: Fields): boolean {
  return VEHICLE_DATA_FIELDS.some((key) => fields[key] !== null && fields[key] !== undefined);
}

const orNull = (v: string): string | null => (v === '' ? null : v);

/** The first readable value of a header, newest row first; every row's cell counts as used. */
function firstOf<T>(
  rows: readonly RowReader[],
  header: string,
  read: (raw: string) => Read<T>,
): T | null {
  let found: T | null = null;
  for (const r of rows) {
    const v = r.take(header, read);
    if (found === null && v !== null) found = v;
  }
  return found;
}

function personFields(rows: RowReader[], draft: ContactDraft, today: string): Fields {
  const first = <T>(header: string, read: (raw: string) => Read<T>): T | null =>
    firstOf(rows, header, read);
  const derived = fromRfc(draft.rfc, today);
  for (const r of rows) for (const h of [K.nombre, K.paterno, K.materno, K.rfc, K.tel]) r.use(h);
  const main = rows[0]?.row;
  const name = (header: string): string | null =>
    main === undefined ? null : orNull(get(main, header));
  return {
    first_names: name(K.nombre),
    last_name_1: name(K.paterno),
    last_name_2: name(K.materno),
    person_type: derived.personType,
    birth_date: derived.birthDate,
    nationality: first('NACIONALIDAD', t(60)),
    email: first('E-MAIL', t(254)),
    phone: draft.phone,
    street: first('CALLE Y NO.', t(200)),
    postal_code: first('C.P.', postalCode),
    colony: first('COLONIA', t(120)),
    municipality: first('MUNICIPIO O ALCALDIA', t(120)),
    state: first('ESTADO', t(60)),
    extra: {
      _derived: {
        ...(derived.personType === null ? {} : { person_type: 'RFC' }),
        ...(derived.birthDate === null ? {} : { birth_date: 'RFC' }),
      },
    },
  };
}

function vehicleFields(r: RowReader): Fields {
  return {
    vin: r.take(K.serie, upper(30)),
    plates: r.take(K.placas, upper(15)),
    engine_number: r.take('MOTOR', t(40)),
    brand: r.take('MARCA', t(60)),
    description: r.take('DESCRIPCION', t(200)),
    model_year: r.take('MODELO', (raw) => integer(raw, 1900, 2100)),
    use: r.take('USO DE LA UNIDAD', t(60)),
    circulation_state: r.take('ESTADO DONDE CIRCULA', t(60)),
    origin: 'residentes',
  };
}

function policyFields(r: RowReader): Fields {
  const receipts = ['RECIBO 1', 'RECIBO 2', 'RECIBO 3', 'RECIBO 4'].flatMap((h, i) => {
    const v = r.raw(h);
    if (v === '') return [];
    r.use(h);
    return [{ number: i + 1, value: v }];
  });
  const agentInfo = Object.fromEntries(
    ['AGENTE', 'CLAVE EMPLEADO', 'NUMERO PROMOTOR', 'CLAVE DE AGENTE', 'EMITIO', 'OFICINA'].flatMap(
      (h) => {
        const cell = cellAt(r.row, h);
        if (cell === undefined) return [];
        r.use(h);
        return [[cell.title, cell.value]];
      },
    ),
  );
  return {
    line: r.take('RAMO', policyLine),
    insurer: insurerOf(r.row.sheet),
    policy_number: r.take(K.poliza, t(60)) ?? r.take(K.numeroPoliza, t(60)),
    previous_policy_number: r.take('POLIZA ANTERIOR', t(60)),
    renewal_policy_number: r.take('POLIZA RENOVACION', t(60)),
    issued_on: r.take('FECHA DE EMISION', date),
    start_on: r.take(K.inicio, date),
    end_on: r.take(K.fin, date),
    new_or_renewal: r.take('NUEVA RENOVACION', t(40)),
    product: r.take(K.producto, t(120)),
    package: r.take(K.paquete, t(120)),
    payment_frequency: r.take(K.formaPago, t(40)),
    payments_count: r.take('NO. PAGOS', (raw) => integer(raw, 0, 120)),
    net_premium: r.take(K.neta, money),
    policy_fee: r.take(K.gastos, money),
    installment_surcharge: r.take(K.recargo, money),
    tax: r.take(K.iva, money),
    total_premium: r.take(K.total, money),
    commission: r.take(K.comision, money),
    commission_paid: r.take('PAGO DE COMISION', t(60)),
    payment_status: r.take('ESTATUS DEL PAGO', t(60)),
    payment_date: r.take('FECHA DE PAGO', date),
    cancel_ot: r.take(K.otCanc, t(200)),
    cancel_date: r.take(K.fechaCanc, date),
    observations: r.take('OBSERVACIONES', t(2000)),
    receipts,
    agent_info: agentInfo,
  };
}

/** Other people named in the row: the titular again (a role), a new person, or a note. */
function namedPeople(r: RowReader): { role: Role; name: string | null }[] {
  const titular = nameBag(fullName(r.row));
  const out: { role: Role; name: string | null }[] = [];
  const consider = (role: Role, headers: string[], value: string): void => {
    if (value.trim() === '') return;
    const same = nameBag(value) === titular;
    if (!same && !looksLikeName(value)) {
      r.notes.push(`${role} nombrado con un texto que no parece nombre: revisar en "Más datos"`);
      return;
    }
    for (const h of headers) r.use(h);
    out.push({ role, name: same ? null : value.trim() });
  };
  consider('asegurado', ['NOMBRE COMPLETO DEL ASEGURADO'], r.raw('NOMBRE COMPLETO DEL ASEGURADO'));
  const parts = ['NOMBRE COND.', 'PATERNO COND.', 'MATERNO COND.'];
  const byParts = parts
    .map((h) => r.raw(h))
    .filter((v) => v !== '')
    .join(' ');
  const written = r.raw('CONDUCTOR PRINCIPAL');
  const principal = written === '' ? byParts : written;
  const condHeaders = ['CONDUCTOR PRINCIPAL', ...parts];
  consider('conductor', condHeaders, principal);
  if (out.some((p) => p.role === 'conductor' && p.name === null)) r.use('R.F.C. COND.');
  consider('conductor', ['CONDUCTOR HABITUAL'], r.raw('CONDUCTOR HABITUAL'));
  return out;
}

/** People sharing a phone form a group; its main person is the one who kept the WhatsApp. */
function phoneGroups(drafts: readonly ContactDraft[]): Map<string, string> {
  const phoneMain = new Map<string, string>();
  for (const d of drafts)
    if (d.phone !== null && d.wa_id !== null && d.name !== '') phoneMain.set(d.phone, d.importKey);
  const mainOf = new Map<string, string>(); // member key -> main key
  for (const d of drafts) {
    const main = d.phone === null ? undefined : phoneMain.get(d.phone);
    if (main !== undefined && main !== d.importKey && d.name !== '') mainOf.set(d.importKey, main);
  }
  return mainOf;
}

type Payload = PortfolioPayload;

/** Where a person's rows go: the payload, that person's cars so far and the groups. */
interface RowContext {
  readonly payload: Payload;
  readonly person: string | null;
  readonly cars: Map<string, string>;
  readonly mainOf: ReadonlyMap<string, string>;
}

function carKeyOf(r: RowReader): string {
  const serie = r.raw(K.serie).toUpperCase().replace(/\s+/gu, '');
  if (serie !== '') return serie;
  const plates = r.raw(K.placas).toUpperCase();
  return plates === '' ? where(r.row) : plates;
}

/** One policy per row, its car when vehicle data is present (once per serie), and the people the row names. */
function addRow(ctx: RowContext, r: RowReader): void {
  const { payload, person, cars, mainOf } = ctx;
  const fields = vehicleFields(r);
  let car: string | null = null;
  if (hasVehicleData(fields)) {
    const carKey = carKeyOf(r);
    const existing = cars.get(carKey);
    if (existing === undefined) {
      car = `v:${where(r.row)}`;
      cars.set(carKey, car);
      payload.vehicles.push({ ref: car, owner: person, fields });
    } else {
      car = existing;
    }
  }
  const people: { person: string; role: Role }[] = [];
  if (person !== null) people.push({ person, role: 'contratante' });
  else r.notes.push('póliza sin contratante: falta saber de quién es');
  for (const named of namedPeople(r)) {
    if (named.name === null) {
      if (person !== null) people.push({ person, role: named.role });
      continue;
    }
    const ref = `persona:${where(r.row)}:${named.role}`;
    payload.new_people.push({ ref, name: named.name });
    if (person !== null) payload.groups.push({ member: ref, main: mainOf.get(person) ?? person });
    people.push({ person: ref, role: named.role });
  }
  const policy = policyFields(r);
  r.notes.unshift(...rowNotes(r.row));
  const cells = Object.fromEntries(r.row.cells.map((c) => [c.title, c.value]));
  payload.policies.push({
    ref: `p:${where(r.row)}`,
    vehicle: car,
    fields: {
      ...policy,
      review_notes: r.notes,
      extra: r.extra(),
      source: { sheet: r.row.sheet, row: r.row.row, cells },
    },
    people,
  });
}

function accounting(readers: readonly RowReader[]): PortfolioCounts {
  const cells = readers.reduce((n, r) => n + r.row.cells.length, 0);
  const cellsInFields = readers.reduce((n, r) => n + r.usedCount(), 0);
  const cellsInExtra = readers.reduce((n, r) => n + Object.keys(r.extra()).length, 0);
  if (cellsInFields + cellsInExtra !== cells) {
    throw new Error(
      `cell accounting failed: ${String(cellsInFields)} + ${String(cellsInExtra)} != ${String(cells)}`,
    );
  }
  const unreadable = readers.reduce((n, r) => n + r.unreadable, 0);
  return { cells, cellsInFields, cellsInExtra, unreadable };
}

const isRow = (r: SourceRow | undefined): r is SourceRow => r !== undefined;

export function buildPortfolio(
  rows: readonly SourceRow[],
  drafts: readonly ContactDraft[],
  input: { batch: string; contactsBatch: string; today: string },
): { payload: PortfolioPayload; counts: PortfolioCounts } {
  const byRef = new Map(rows.map((r) => [where(r), r]));
  const mainOf = phoneGroups(drafts);
  const payload: Payload = {
    batch: input.batch,
    contacts_batch: input.contactsBatch,
    people: [],
    new_people: [],
    groups: [...mainOf].map(([member, main]) => ({ member, main })),
    drop_contacts: [],
    vehicles: [],
    policies: [],
  };
  const readers: RowReader[] = [];
  for (const d of drafts) {
    const own = d.importKey.split(',').map((ref) => byRef.get(ref));
    const found = own.filter(isRow);
    if (found.length !== own.length) throw new Error(`rows of ${d.importKey} not found`);
    const rs = found.map((r) => new RowReader(r));
    readers.push(...rs);
    const person = d.name === '' ? null : d.importKey;
    if (person === null) payload.drop_contacts.push(d.importKey);
    else
      payload.people.push({
        key: d.importKey,
        fields: { ...personFields(rs, d, input.today), rfc: d.rfc },
      });
    const ctx: RowContext = { payload, person, cars: new Map(), mainOf };
    for (const r of rs) addRow(ctx, r);
  }
  return { payload, counts: accounting(readers) };
}
