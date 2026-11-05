"use client";

import { useActionState, useState } from "react";
import { createTokenAction } from "@/app/actions/tokens";

export function TokenCreator({ crmUrl }: { crmUrl: string }) {
  const [state, action, pending] = useActionState(createTokenAction, undefined);
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-3">
      <form action={action} className="flex flex-wrap gap-2">
        <input className="input max-w-xs" name="label" placeholder="Nombre de la computadora (opcional)" />
        <button className="btn-primary" disabled={pending}>Generar clave para la extensión</button>
      </form>
      {state?.token && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm">
          <p className="mb-2 font-medium text-green-800">Copia esta clave ahora. No se vuelve a mostrar.</p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="break-all rounded bg-white px-2 py-1 font-mono text-xs">{state.token}</code>
            <button
              type="button"
              className="btn-secondary"
              onClick={async () => {
                await navigator.clipboard.writeText(state.token!);
                setCopied(true);
              }}
            >
              {copied ? "Copiada" : "Copiar"}
            </button>
          </div>
          <p className="mt-3 text-slate-600">
            En la extensión pega la dirección del CRM <code className="font-mono">{crmUrl}</code> y esta clave.
          </p>
        </div>
      )}
    </div>
  );
}
