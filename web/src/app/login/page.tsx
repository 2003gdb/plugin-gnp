import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { login } from "@/app/actions/auth";
import { countUsers, registrationOpen } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/clientes");
  if (countUsers() === 0) redirect("/registro");
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="card w-full max-w-sm">
        <h1 className="mb-1 text-xl font-semibold">CRM Autos</h1>
        <p className="mb-6 text-sm text-slate-500">Entra con tu cuenta</p>
        <AuthForm action={login} submitLabel="Entrar" />
        {registrationOpen() && (
          <p className="mt-4 text-center text-sm text-slate-500">
            ¿No tienes cuenta? <Link className="text-blue-700 hover:underline" href="/registro">Crear cuenta</Link>
          </p>
        )}
      </div>
    </main>
  );
}
