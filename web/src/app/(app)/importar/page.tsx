import { requireUser } from "@/lib/auth";
import { listImports } from "@/lib/db";
import { ImportWizard } from "@/components/ImportWizard";

export default async function ImportarPage() {
  const user = await requireUser();
  const history = listImports(user.id);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Importar Excel</h1>
        <p className="text-sm text-slate-500">Sube tu archivo, revisa lo que detecté y confirma.</p>
      </div>
      <ImportWizard />
      {history.length > 0 && (
        <section className="card text-sm">
          <h2 className="mb-2 font-semibold">Importaciones anteriores</h2>
          <ul className="space-y-1 text-slate-600">
            {history.map((h) => (
              <li key={h.id}>
                {h.created_at.slice(0, 16)} · {h.filename}
                {h.sheet && ` (${h.sheet})`} · {h.created_count} nuevos, {h.updated_count} actualizados, {h.vehicles_count} vehículos
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
