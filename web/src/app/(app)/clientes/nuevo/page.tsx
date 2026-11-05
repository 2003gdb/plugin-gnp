import Link from "next/link";
import { FieldInputs } from "@/components/FieldInputs";
import { CLIENT_FIELDS, VEHICLE_FIELDS } from "@/lib/fields";
import { createClientAction } from "@/app/actions/clients";

export default function NuevoClientePage() {
  return (
    <div className="space-y-5">
      <div>
        <Link className="text-sm text-slate-500 hover:underline" href="/clientes">Clientes</Link>
        <h1 className="text-2xl font-semibold">Nuevo cliente</h1>
      </div>
      <form action={createClientAction} className="space-y-6">
        <div className="card"><FieldInputs fields={CLIENT_FIELDS} /></div>
        <div className="card">
          <p className="mb-4 text-sm text-slate-500">Vehículo (opcional, puedes agregarlo después)</p>
          <FieldInputs fields={VEHICLE_FIELDS} prefix="v_" />
        </div>
        <button className="btn-primary">Guardar cliente</button>
      </form>
    </div>
  );
}
