import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getClient, listClients } from "@/lib/db";
import { fullName } from "@/lib/mx";
import { missing } from "@/lib/readiness";

export default async function ClientesPage({ searchParams }: PageProps<"/clientes">) {
  const user = await requireUser();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const clients = listClients(user.id, q);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-semibold">Clientes</h1>
        <Link className="btn-secondary" href="/clientes/nuevo">Nuevo cliente</Link>
        <Link className="btn-primary" href="/importar">Importar Excel</Link>
      </div>

      <form className="flex gap-2" role="search">
        <input className="input max-w-md" name="q" defaultValue={q} placeholder="Buscar por nombre, RFC, correo o teléfono" />
        <button className="btn-secondary">Buscar</button>
      </form>

      {clients.length === 0 ? (
        <div className="card text-center">
          {q ? (
            <p className="text-slate-600">No hay clientes que coincidan con “{q}”.</p>
          ) : (
            <>
              <p className="mb-4 text-slate-600">Todavía no hay clientes. Sube tu Excel y el sistema lo acomoda solo.</p>
              <Link className="btn-primary" href="/importar">Importar Excel</Link>
            </>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Nombre</th>
                <th className="px-4 py-3">RFC</th>
                <th className="px-4 py-3">Teléfono</th>
                <th className="px-4 py-3">Vehículos</th>
                <th className="px-4 py-3">Para cotizar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {clients.map((c) => {
                const full = c.vehicleCount ? getClient(user.id, c.id) : null;
                const faltan = missing(c.data, full?.vehicles[0]?.data, "quote");
                return (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link className="font-medium text-blue-700 hover:underline" href={`/clientes/${c.id}`}>
                        {fullName(c.data) || c.data.email || `Cliente ${c.id}`}
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{c.data.rfc ?? ""}</td>
                    <td className="px-4 py-3">{c.data.telefono ?? ""}</td>
                    <td className="px-4 py-3">{c.vehicleCount}</td>
                    <td className="px-4 py-3">
                      {faltan.length === 0 ? (
                        <span className="rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700">Completo</span>
                      ) : (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700" title={faltan.join(", ")}>
                          Faltan {faltan.length}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
