import { headers } from "next/headers";
import { requireUser } from "@/lib/auth";
import { listTokens } from "@/lib/db";
import { TokenCreator } from "@/components/TokenCreator";
import { ConfirmButton } from "@/components/ConfirmButton";
import { revokeTokenAction } from "@/app/actions/tokens";

export default async function ExtensionPage() {
  const user = await requireUser();
  const tokens = listTokens(user.id);
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  const crmUrl = `${proto}://${host}`;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Extensión para el portal GNP</h1>

      <section className="card space-y-3 text-sm">
        <h2 className="text-base font-semibold">1. Instalar la extensión (Chrome o Edge)</h2>
        <ol className="list-decimal space-y-1 pl-5 text-slate-700">
          <li>Abre <code className="font-mono">chrome://extensions</code> (en Edge <code className="font-mono">edge://extensions</code>).</li>
          <li>Activa el “Modo de desarrollador”.</li>
          <li>Presiona “Cargar descomprimida” y elige la carpeta <code className="font-mono">extension</code> del proyecto.</li>
          <li>Fija el ícono “Asistente GNP” en la barra para tenerlo a la mano.</li>
        </ol>
      </section>

      <section className="card space-y-3 text-sm">
        <h2 className="text-base font-semibold">2. Conectar la extensión con tu CRM</h2>
        <p className="text-slate-600">Genera una clave, ábre la extensión y pégala junto con la dirección del CRM.</p>
        <TokenCreator crmUrl={crmUrl} />
        {tokens.length > 0 && (
          <table className="mt-2 w-full text-sm">
            <thead className="text-left text-xs uppercase text-slate-500">
              <tr><th className="py-2">Computadora</th><th>Creada</th><th>Último uso</th><th></th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tokens.map((t) => (
                <tr key={t.id}>
                  <td className="py-2">{t.label}</td>
                  <td>{t.created_at.slice(0, 16)}</td>
                  <td>{t.last_used_at?.slice(0, 16) ?? "Nunca"}</td>
                  <td className="text-right">
                    <form action={revokeTokenAction.bind(null, t.id)}>
                      <ConfirmButton className="text-red-700 hover:underline" message="La extensión con esta clave dejará de funcionar. ¿Revocar?">
                        Revocar
                      </ConfirmButton>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card space-y-2 text-sm">
        <h2 className="text-base font-semibold">3. Cotizar</h2>
        <ol className="list-decimal space-y-1 pl-5 text-slate-700">
          <li>Entra al portal de intermediarios GNP con tu usuario, como siempre.</li>
          <li>Abre el cotizador de autos.</li>
          <li>Presiona el ícono de la extensión, busca al cliente y elige el vehículo.</li>
          <li>Presiona “Llenar esta página” en cada paso. Revisa lo marcado en amarillo.</li>
          <li>Tú presionas “Siguiente”, “Cotizar” y al final “Emitir”. La extensión nunca envía nada por ti.</li>
        </ol>
        <p className="text-slate-500">
          Para probar sin entrar a GNP abre el <a className="text-blue-700 hover:underline" href="/simulador/index.html" target="_blank">simulador de cotizador</a>.
        </p>
      </section>
    </div>
  );
}
