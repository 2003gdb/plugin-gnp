import type { JSX } from 'react';
import { signOut } from '@/app/actions/session';

// Top bar during onboarding: app name and a way out.
export default function OnboardingLayout({ children }: LayoutProps<'/'>): JSX.Element {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between border-b border-neutral-200 px-5 py-4">
        <span className="text-sm font-semibold">Asistente de seguros</span>
        <form action={signOut}>
          <button className="text-sm text-neutral-500 hover:text-neutral-900">Salir</button>
        </form>
      </header>
      <div className="flex flex-1 flex-col">{children}</div>
    </div>
  );
}
