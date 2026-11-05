// Turns spreadsheet rows + a column mapping into clean client and vehicle records.
// Runs both in the browser (preview) and on the server (actual import).
import { FIELDS, FIELD_BY_KEY, type FieldDef } from "../fields";
import {
  RE_CURP, RE_EMAIL, RE_RFC, RE_VIN, canonicalBrand, canonicalEstado, clean, fullName, infoFromCURP, infoFromRFC,
  norm, normalizeCP, normalizePhone, parseDate, splitAddress, splitFullName, splitVehicle, upperId,
} from "../mx";
import type { Data } from "../db";

export type Mapping = Record<number, string>; // column index -> field key ("" = ignore)

export type ImportRecord = {
  rowNumber: number; // 1-based row in the sheet, for the user
  cliente: Data;
  vehiculo: Data;
  issues: string[];
  notes: string[];
  key: string; // identity used to group rows of the same person
  skip: boolean; // no usable name/identifier
};

export function matchOption(f: FieldDef, value: string): string | null {
  if (!f.options) return null;
  const n = norm(value);
  if (!n) return null;
  for (const o of f.options) if (norm(o) === n) return o;
  for (const [o, aliases] of Object.entries(f.valueAliases ?? {})) if (aliases.includes(n)) return o;
  for (const o of f.options) if (norm(o).startsWith(n) || n.startsWith(norm(o))) return o;
  return null;
}

function setIfEmpty(d: Data, k: string, v: string | undefined) {
  if (v && !d[k]) d[k] = v;
}

export function buildRecord(row: string[], rowNumber: number, mapping: Mapping): ImportRecord {
  const raw: Record<string, string[]> = {};
  for (const [col, key] of Object.entries(mapping)) {
    if (!key) continue;
    const v = clean(row[Number(col)]);
    if (!v) continue;
    (raw[key] ??= []).push(v);
  }
  const first = (k: string) => raw[k]?.[0] ?? "";
  const cliente: Data = {};
  const vehiculo: Data = {};
  const issues: string[] = [];
  const notes: string[] = [];

  for (const f of FIELDS) {
    const v = raw[f.key]?.join(" ");
    if (v) (f.entity === "cliente" ? cliente : vehiculo)[f.key] = v;
  }

  // ---- identifiers first, the name split uses them
  if (cliente.rfc) {
    const r = upperId(cliente.rfc);
    cliente.rfc = r;
    if (!RE_RFC.test(r)) issues.push(`RFC con formato raro: ${r}`);
  }
  if (cliente.curp) {
    const c = upperId(cliente.curp);
    cliente.curp = c;
    if (!RE_CURP.test(c)) issues.push(`CURP con formato raro: ${c}`);
  }

  // ---- composite columns
  if (first("_nombreCompleto")) {
    const s = splitFullName(first("_nombreCompleto"), cliente.curp || cliente.rfc);
    setIfEmpty(cliente, "nombre", s.nombre);
    setIfEmpty(cliente, "apellidoPaterno", s.apellidoPaterno);
    setIfEmpty(cliente, "apellidoMaterno", s.apellidoMaterno);
    notes.push("Nombre completo separado en nombre y apellidos");
  }
  if (first("_apellidos")) {
    const parts = clean(first("_apellidos")).split(" ");
    // keep particles with the following word: "de la Cruz"
    const s = splitFullName(`X ${parts.join(" ")}`);
    if (s.apellidoMaterno || s.apellidoPaterno) {
      setIfEmpty(cliente, "apellidoPaterno", s.apellidoPaterno);
      setIfEmpty(cliente, "apellidoMaterno", s.apellidoMaterno);
    }
  }
  if (first("_vehiculo")) {
    const v = splitVehicle(first("_vehiculo"));
    setIfEmpty(vehiculo, "marca", v.marca);
    setIfEmpty(vehiculo, "modelo", v.modelo);
    setIfEmpty(vehiculo, "version", v.version);
    setIfEmpty(vehiculo, "anio", v.anio);
    notes.push("Descripción del vehículo separada en marca, modelo y año");
  }
  if (first("_direccion")) {
    const a = splitAddress(first("_direccion"));
    for (const [k, v] of Object.entries(a)) setIfEmpty(cliente, k, v);
  }

  // ---- per field clean up
  if (cliente.email) {
    cliente.email = cliente.email.toLowerCase().replace(/\s/g, "");
    if (!RE_EMAIL.test(cliente.email)) issues.push(`Correo inválido: ${cliente.email}`);
  }
  if (cliente.telefono) {
    const p = normalizePhone(cliente.telefono);
    if (p.length !== 10) issues.push(`Teléfono no tiene 10 dígitos: ${cliente.telefono}`);
    cliente.telefono = p || cliente.telefono;
  }
  if (cliente.codigoPostal) {
    const cp = normalizeCP(cliente.codigoPostal);
    if (cp.length !== 5) issues.push(`Código postal inválido: ${cliente.codigoPostal}`);
    cliente.codigoPostal = cp || cliente.codigoPostal;
  }
  if (cliente.fechaNacimiento) {
    const d = parseDate(cliente.fechaNacimiento);
    if (d) cliente.fechaNacimiento = d;
    else issues.push(`No entendí la fecha de nacimiento: ${cliente.fechaNacimiento}`);
  }
  if (cliente.estado) {
    const e = canonicalEstado(cliente.estado);
    if (e) cliente.estado = e;
    else issues.push(`Estado no reconocido: ${cliente.estado}`);
  }
  for (const k of ["sexo", "estadoCivil", "tipoPersona"]) {
    if (cliente[k]) {
      const o = matchOption(FIELD_BY_KEY[k], cliente[k]);
      if (o) cliente[k] = o;
      else issues.push(`${FIELD_BY_KEY[k].label} no reconocido: ${cliente[k]}`);
    }
  }

  // ---- fill blanks from CURP / RFC
  if (cliente.curp) {
    const info = infoFromCURP(cliente.curp);
    if (!cliente.fechaNacimiento && info.fechaNacimiento) {
      cliente.fechaNacimiento = info.fechaNacimiento;
      notes.push("Fecha de nacimiento tomada del CURP");
    }
    if (!cliente.sexo && info.sexo) {
      cliente.sexo = info.sexo;
      notes.push("Sexo tomado del CURP");
    }
  }
  if (cliente.rfc && !cliente.fechaNacimiento) {
    const info = infoFromRFC(cliente.rfc);
    if (info.fechaNacimiento) {
      cliente.fechaNacimiento = info.fechaNacimiento;
      notes.push("Fecha de nacimiento tomada del RFC");
    }
  }
  if (cliente.rfc && !cliente.tipoPersona && RE_RFC.test(cliente.rfc)) {
    cliente.tipoPersona = cliente.rfc.length === 12 ? "Moral" : "Física";
  }

  // ---- vehicle
  if (vehiculo.marca) {
    const b = canonicalBrand(vehiculo.marca);
    if (b) vehiculo.marca = b;
  }
  if (vehiculo.anio) {
    let y = vehiculo.anio.replace(/\D/g, "");
    if (y.length === 2) y = (Number(y) > (new Date().getFullYear() % 100) + 1 ? "19" : "20") + y;
    if (!/^(19[5-9]\d|20[0-4]\d)$/.test(y)) issues.push(`Año del vehículo raro: ${vehiculo.anio}`);
    else vehiculo.anio = y;
  }
  if (vehiculo.numeroSerie) {
    const v = upperId(vehiculo.numeroSerie);
    vehiculo.numeroSerie = v;
    if (!RE_VIN.test(v)) issues.push(`Número de serie no tiene 17 caracteres válidos: ${v}`);
  }
  if (vehiculo.placas) vehiculo.placas = vehiculo.placas.toUpperCase().replace(/\s+/g, "");
  if (vehiculo.numeroMotor) vehiculo.numeroMotor = vehiculo.numeroMotor.toUpperCase();
  for (const k of ["uso", "paquete", "formaPago"]) {
    if (vehiculo[k]) {
      const o = matchOption(FIELD_BY_KEY[k], vehiculo[k]);
      if (o) vehiculo[k] = o;
    }
  }
  if (vehiculo.inicioVigencia) {
    const d = parseDate(vehiculo.inicioVigencia);
    if (d) vehiculo.inicioVigencia = d;
  }

  const name = fullName(cliente);
  const key = cliente.rfc || cliente.curp || cliente.email || norm(name);
  const skip = !name && !cliente.rfc && !cliente.email;
  if (skip) issues.push("Fila sin nombre ni RFC ni correo, no se importará");
  return { rowNumber, cliente, vehiculo, issues, notes, key, skip };
}

export type GroupedClient = { key: string; cliente: Data; vehiculos: Data[]; rows: number[]; issues: string[] };

/** Several rows can be the same person with different cars. */
export function groupRecords(records: ImportRecord[]): GroupedClient[] {
  const byKey = new Map<string, GroupedClient>();
  for (const r of records) {
    if (r.skip) continue;
    let g = byKey.get(r.key);
    if (!g) {
      g = { key: r.key, cliente: { ...r.cliente }, vehiculos: [], rows: [], issues: [] };
      byKey.set(r.key, g);
    } else {
      for (const [k, v] of Object.entries(r.cliente)) setIfEmpty(g.cliente, k, v);
    }
    g.rows.push(r.rowNumber);
    g.issues.push(...r.issues);
    if (Object.keys(r.vehiculo).length) {
      const dup = g.vehiculos.find(
        (v) =>
          (v.numeroSerie && v.numeroSerie === r.vehiculo.numeroSerie) ||
          (!v.numeroSerie && norm(`${v.marca} ${v.modelo} ${v.anio}`) === norm(`${r.vehiculo.marca} ${r.vehiculo.modelo} ${r.vehiculo.anio}`)),
      );
      if (!dup) g.vehiculos.push({ ...r.vehiculo });
    }
  }
  return [...byKey.values()];
}
