import Link from "next/link";
import { AddContactForm } from "@/components/crm/add-contact-form";
import { formatPhone, formatShortDate, stageLabel } from "@/components/crm/format";
import { createClient } from "@/lib/supabase/server";
import { STAGES, type Stage } from "@/types";

function parseStage(value: string | string[] | undefined): Stage | null {
  return STAGES.find((s) => s.value === value)?.value ?? null;
}

function Chip({ href, active, children }: { href: string; active: boolean; children: string }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`shrink-0 rounded-full border px-4 py-2 text-sm ${
        active ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white text-neutral-700"
      }`}
    >
      {children}
    </Link>
  );
}

export default async function ClientesPage({ searchParams }: PageProps<"/clientes">) {
  const stage = parseStage((await searchParams).etapa);
  const supabase = await createClient();
  let query = supabase
    .from("contacts")
    .select("id, name, wa_id, stage, bot_paused, last_message_at, created_at")
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (stage) query = query.eq("stage", stage);
  const { data: contacts, error } = await query;
  if (error) {
    console.error("clientes list", error);
    throw new Error("No se pudieron cargar tus clientes.");
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold">Clientes</h1>

      <details className="rounded-2xl border border-neutral-200 bg-white p-5">
        <summary className="cursor-pointer text-base font-medium">Agregar cliente</summary>
        <AddContactForm />
      </details>

      <nav aria-label="Filtrar por etapa" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
        <Chip href="/clientes" active={!stage}>
          Todos
        </Chip>
        {STAGES.map((s) => (
          <Chip key={s.value} href={`/clientes?etapa=${s.value}`} active={stage === s.value}>
            {s.label}
          </Chip>
        ))}
      </nav>

      {contacts.length === 0 ? (
        <p className="py-10 text-center text-neutral-500">
          {stage
            ? "No hay clientes en esta etapa."
            : "Aún no tienes clientes. Cuando alguien escriba a tu WhatsApp aparecerá aquí."}
        </p>
      ) : (
        <ul className="divide-y divide-neutral-200 rounded-2xl border border-neutral-200 bg-white">
          {contacts.map((c) => (
            <li key={c.id}>
              <Link href={`/clientes/${c.id}`} className="flex items-center gap-3 px-5 py-4 hover:bg-neutral-50">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-medium">{c.name || formatPhone(c.wa_id)}</p>
                  <p className="flex flex-wrap items-center gap-2 text-sm text-neutral-500">
                    <span>{stageLabel(c.stage)}</span>
                    {c.bot_paused ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">Bot pausado</span>
                    ) : null}
                  </p>
                </div>
                {c.last_message_at ? (
                  <span className="shrink-0 text-sm text-neutral-500">{formatShortDate(c.last_message_at)}</span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
