"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import {
  addVehicle, createClient, deleteClient, deleteVehicle, getClient, updateClient, updateVehicle,
} from "@/lib/db";
import { CLIENT_FIELDS, VEHICLE_FIELDS } from "@/lib/fields";
import { readFields } from "@/components/FieldInputs";
import { normalizeCP, normalizePhone, upperId } from "@/lib/mx";

function tidyClient(d: Record<string, string>) {
  if (d.rfc) d.rfc = upperId(d.rfc);
  if (d.curp) d.curp = upperId(d.curp);
  if (d.telefono) d.telefono = normalizePhone(d.telefono) || d.telefono;
  if (d.codigoPostal) d.codigoPostal = normalizeCP(d.codigoPostal);
  if (d.email) d.email = d.email.toLowerCase();
  return d;
}

function tidyVehicle(d: Record<string, string>) {
  if (d.numeroSerie) d.numeroSerie = upperId(d.numeroSerie);
  if (d.placas) d.placas = d.placas.toUpperCase();
  return d;
}

export async function createClientAction(form: FormData) {
  const user = await requireUser();
  const id = createClient(user.id, tidyClient(readFields(form, CLIENT_FIELDS)));
  const v = tidyVehicle(readFields(form, VEHICLE_FIELDS, "v_"));
  if (Object.keys(v).length) addVehicle(user.id, id, v);
  redirect(`/clientes/${id}`);
}

export async function updateClientAction(id: number, form: FormData) {
  const user = await requireUser();
  if (!getClient(user.id, id)) return;
  updateClient(user.id, id, tidyClient(readFields(form, CLIENT_FIELDS)));
  revalidatePath(`/clientes/${id}`);
}

export async function deleteClientAction(id: number) {
  const user = await requireUser();
  deleteClient(user.id, id);
  redirect("/clientes");
}

export async function addVehicleAction(clientId: number, form: FormData) {
  const user = await requireUser();
  addVehicle(user.id, clientId, tidyVehicle(readFields(form, VEHICLE_FIELDS, "v_")));
  revalidatePath(`/clientes/${clientId}`);
}

export async function updateVehicleAction(vehicleId: number, clientId: number, form: FormData) {
  const user = await requireUser();
  updateVehicle(user.id, vehicleId, tidyVehicle(readFields(form, VEHICLE_FIELDS, `v${vehicleId}_`)));
  revalidatePath(`/clientes/${clientId}`);
}

export async function deleteVehicleAction(vehicleId: number, clientId: number) {
  const user = await requireUser();
  deleteVehicle(user.id, vehicleId);
  revalidatePath(`/clientes/${clientId}`);
}
