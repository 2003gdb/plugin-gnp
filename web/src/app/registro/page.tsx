import Link from "next/link";
import { connection } from "next/server";
import { AuthForm } from "@/components/AuthForm";
import { register } from "@/app/actions/auth";
import { countUsers, registrationOpen } from "@/lib/db";

export default async function RegisterPage() {
  await connection(); // depends on the database, never prerender
  const first = countUsers() === 0;
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="card w-full max-w-sm">
        <h1 className="mb-1 text-xl font-semibold">Crear cuenta</h1>
        <p className="mb-6 text-sm text-slate-500">
          {first ? "Es la primera vez que se abre el CRM. Crea la cuenta del agente." : "Crea una cuenta nueva."}
        </p>
        {registrationOpen() ? (
          <AuthForm action={register} submitLabel="Crear cuenta" withName />
        ) : (
          <p className="text-sm text-slate-600">El registro está cerrado.</p>
        )}
        {!first && (
          <p className="mt-4 text-center text-sm text-slate-500">
            <Link className="text-blue-700 hover:underline" href="/login">Ya tengo cuenta</Link>
          </p>
        )}
      </div>
    </main>
  );
}
