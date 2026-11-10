import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAgent } from "@/lib/auth";
import { signOut } from "@/app/actions/session";

// Shell for signed in agents who finished onboarding: top bar with the two main sections.
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const agent = await requireAgent();
  if (agent.onboarding_step < 3) redirect("/bienvenida");

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col">
      <header className="flex items-center justify-between gap-4 border-b border-neutral-200 px-5 py-4">
        <nav className="flex gap-5 text-sm font-medium">
          <Link href="/clientes" className="hover:underline">Clientes</Link>
          <Link href="/probar" className="hover:underline">Probar</Link>
          <Link href="/ajustes" className="hover:underline">Ajustes</Link>
        </nav>
        <form action={signOut}>
          <button className="text-sm text-neutral-500 hover:text-neutral-900">Salir</button>
        </form>
      </header>
      <main className="flex-1 px-5 py-6">{children}</main>
    </div>
  );
}
