import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { logout } from "@/app/actions/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/clientes" className="font-semibold text-slate-900">CRM Autos</Link>
          <nav className="flex flex-wrap gap-4 text-sm">
            <Link className="text-slate-600 hover:text-slate-900" href="/clientes">Clientes</Link>
            <Link className="text-slate-600 hover:text-slate-900" href="/importar">Importar Excel</Link>
            <Link className="text-slate-600 hover:text-slate-900" href="/extension">Extensión GNP</Link>
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm text-slate-500">
            <span className="hidden sm:inline">{user.name}</span>
            <form action={logout}>
              <button className="text-slate-500 hover:text-slate-900">Salir</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
