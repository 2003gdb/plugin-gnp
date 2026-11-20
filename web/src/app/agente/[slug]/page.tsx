import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { JSX } from 'react';
import { loadAgentPage } from '@/lib/onboarding/agent-page';
import type { AgentPage } from '@/lib/onboarding/agent-page';

const ROLE = 'Agente de seguros';

function displayName(page: AgentPage): string {
  return page.name.trim() !== '' ? page.name.trim() : ROLE;
}

export async function generateMetadata({ params }: PageProps<'/agente/[slug]'>): Promise<Metadata> {
  const { slug } = await params;
  const page = await loadAgentPage(slug);
  if (page === null) return {};
  return {
    title: `${displayName(page)} | ${ROLE}`,
    ...(page.description === null ? {} : { description: page.description }),
  };
}

/** The agent's public page: who they are and how to reach them. Open to visitors without a session. */
export default async function AgentPublicPage({
  params,
}: PageProps<'/agente/[slug]'>): Promise<JSX.Element> {
  const { slug } = await params;
  const page = await loadAgentPage(slug);
  if (page === null) notFound();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-10 px-6 py-14">
      <header className="space-y-3">
        <p className="text-base text-neutral-600">
          {page.city === null ? ROLE : `${ROLE} en ${page.city}`}
        </p>
        <h1 className="text-4xl font-semibold tracking-tight break-words sm:text-5xl">
          {displayName(page)}
        </h1>
      </header>

      {page.description === null ? null : (
        <p className="text-xl leading-relaxed text-neutral-800">{page.description}</p>
      )}

      <section className="space-y-2 border-t border-neutral-200 pt-8">
        <h2 className="text-lg font-semibold">Seguros de auto</h2>
        <p className="text-base text-neutral-600">
          Te ayudo a cotizar el seguro de tu auto y te acompaño en cada paso.
        </p>
      </section>

      <Contact page={page} />

      <footer className="mt-auto pt-6 text-sm text-neutral-500">
        Página creada con Asistente de seguros.
      </footer>
    </main>
  );
}

function Contact({ page }: { page: AgentPage }): JSX.Element | null {
  const digits = page.whatsapp_phone?.replace(/\D/g, '') ?? '';
  if (digits === '' && page.public_email === null) return null;
  return (
    <section className="space-y-4 border-t border-neutral-200 pt-8">
      <h2 className="text-lg font-semibold">Contacto</h2>
      {digits === '' ? null : (
        <a
          href={`https://wa.me/${digits}`}
          className="inline-flex w-full items-center justify-center rounded-xl bg-neutral-900 px-5 py-3 text-base font-medium text-white transition hover:bg-neutral-700 sm:w-auto"
        >
          Escríbeme por WhatsApp
        </a>
      )}
      {page.public_email === null ? null : (
        <p className="text-base">
          <a
            href={`mailto:${page.public_email}`}
            className="break-all underline underline-offset-4 hover:text-neutral-600"
          >
            {page.public_email}
          </a>
        </p>
      )}
    </section>
  );
}
