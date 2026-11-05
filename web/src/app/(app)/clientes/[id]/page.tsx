import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getClient } from "@/lib/db";
import { CLIENT_FIELDS, VEHICLE_FIELDS } from "@/lib/fields";
import { fullName } from "@/lib/mx";
import { missing } from "@/lib/readiness";
import { FieldInputs } from "@/components/FieldInputs";
import { ConfirmButton } from "@/components/ConfirmButton";
import {
  addVehicleAction, deleteClientAction, deleteVehicleAction, updateClientAction, updateVehicleAction,
} from "@/app/actions/clients";

export default async function ClientePage({ params }: PageProps<"/clientes/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const c = getClient(user.id, Number(id));
  if (!c) notFound();
  const name = fullName(c.data) || c.data.email || `Cliente ${c.id}`;

  return (
    <div className="space-y-6">
      <div>
        <Link className="text-sm text-slate-500 hover:underline" href="/clientes">Clientes</Link>
        <h1 className="text-2xl font-semibold">{name}</h1>
        {c.data.rfc && <p className="font-mono text-sm text-slate-500">{c.data.rfc}</p>}
      </div>

      <section className="card space-y-3">
        <h2 className="font-semibold">Listo para el portal GNP</h2>
        {c.vehicles.length === 0 && <p className="text-sm text-amber-700">Agrega al menos un vehículo para poder cotizar.</p>}
        {(c.vehicles.length ? c.vehicles : [undefined]).map((v, i) => {
          const q = missing(c.data, v?.data, "quote");
          const p = missing(c.data, v?.data, "policy");
          const label = v ? `${v.data.marca ?? ""} ${v.data.modelo ?? ""} ${v.data.anio ?? ""}`.trim() || `Vehículo ${i + 1}` : "Sin vehículo";
          return (
            <div key={v?.id ?? "none"} className="text-sm">
              <span className="font-medium">{label}</span>
              <span className="mx-2 text-slate-300">|</span>
              {q.length ? <span className="text-amber-700">Para cotizar falta {q.join(", ")}</span> : <span className="text-green-700">Cotización completa</span>}
              <span className="mx-2 text-slate-300">|</span>
              {p.length ? <span className="text-slate-500">Para emitir falta {p.join(", ")}</span> : <span className="text-green-700">Emisión completa</span>}
            </div>
          );
        })}
        <p className="text-xs text-slate-500">
          En el portal GNP abre la extensión, busca a este cliente y presiona “Llenar esta página”. La extensión nunca presiona Emitir ni Pagar.
        </p>
      </section>

      <form action={updateClientAction.bind(null, c.id)} className="card space-y-5">
        <FieldInputs fields={CLIENT_FIELDS} values={c.data} />
        <div className="flex gap-3">
          <button className="btn-primary">Guardar cambios</button>
        </div>
      </form>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Vehículos</h2>
        {c.vehicles.map((v) => (
          <details key={v.id} className="card" open={c.vehicles.length === 1}>
            <summary className="cursor-pointer font-medium">
              {`${v.data.marca ?? ""} ${v.data.modelo ?? ""} ${v.data.version ?? ""} ${v.data.anio ?? ""}`.trim() || "Vehículo"}
              {v.data.placas && <span className="ml-2 font-mono text-xs text-slate-500">{v.data.placas}</span>}
            </summary>
            <form action={updateVehicleAction.bind(null, v.id, c.id)} className="mt-4 space-y-4">
              <FieldInputs fields={VEHICLE_FIELDS} values={v.data} prefix={`v${v.id}_`} />
              <div className="flex gap-3">
                <button className="btn-primary">Guardar vehículo</button>
                <ConfirmButton className="btn-danger" message="¿Quitar este vehículo?" formAction={deleteVehicleAction.bind(null, v.id, c.id)}>Quitar vehículo</ConfirmButton>
              </div>
            </form>
          </details>
        ))}
        <details className="card">
          <summary className="cursor-pointer font-medium text-blue-700">Agregar vehículo</summary>
          <form action={addVehicleAction.bind(null, c.id)} className="mt-4 space-y-4">
            <FieldInputs fields={VEHICLE_FIELDS} prefix="v_" />
            <button className="btn-primary">Agregar</button>
          </form>
        </details>
      </section>

      <form action={deleteClientAction.bind(null, c.id)}>
        <ConfirmButton className="btn-danger" message={`¿Borrar a ${name} y sus vehículos?`}>Borrar cliente</ConfirmButton>
      </form>
    </div>
  );
}
