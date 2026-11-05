// Shapes the data the browser extension receives.
import { FIELDS } from "./fields";
import type { Client, ClientRow } from "./db";
import { fullName } from "./mx";

export function extFields() {
  return FIELDS.map((f) => ({
    key: f.key, entity: f.entity, group: f.group, label: f.label, type: f.type,
    formLabels: f.formLabels, options: f.options ?? null, valueAliases: f.valueAliases ?? null,
    requiredForQuote: !!f.requiredForQuote, requiredForPolicy: !!f.requiredForPolicy,
  }));
}

export function extClientSummary(c: ClientRow) {
  return {
    id: c.id,
    nombre: fullName(c.data) || c.data.email || `Cliente ${c.id}`,
    rfc: c.data.rfc ?? "",
    telefono: c.data.telefono ?? "",
    vehiculos: c.vehicleCount,
    actualizado: c.updatedAt,
  };
}

export function extClient(c: Client) {
  return {
    id: c.id,
    nombre: fullName(c.data),
    cliente: c.data,
    vehiculos: c.vehicles.map((v) => ({ id: v.id, ...v.data })),
  };
}
