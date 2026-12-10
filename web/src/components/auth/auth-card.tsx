import type { JSX, ReactNode } from 'react';

/** Centered card layout shared by all authentication screens. */
export function AuthCard({
  title,
  subtitle,
  headerRight,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  headerRight?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}): JSX.Element {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[380px] flex-col justify-center gap-5 px-4 py-10">
      <section className="space-y-5 rounded-2xl border border-neutral-200/80 bg-white p-6 shadow-xs sm:p-7">
        <header className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-xl font-semibold text-neutral-900">{title}</h1>
            {headerRight}
          </div>
          {subtitle !== undefined ? <p className="text-sm text-neutral-500">{subtitle}</p> : null}
        </header>
        {children}
      </section>
      {footer !== undefined ? (
        <div className="text-center text-sm text-neutral-500">{footer}</div>
      ) : null}
    </main>
  );
}
