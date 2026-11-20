// Minimal shared UI. Plain Tailwind, big touch targets, works on phones first.
// Keep this small; styling will be redone later.
import Link from 'next/link';
import type { ComponentProps, JSX, ReactNode } from 'react';

const base =
  'inline-flex w-full items-center justify-center rounded-xl px-5 py-3 text-base font-medium transition disabled:opacity-50 disabled:cursor-not-allowed';
const variants = {
  primary: 'bg-neutral-900 text-white hover:bg-neutral-700',
  secondary: 'border border-neutral-300 bg-white text-neutral-900 hover:bg-neutral-50',
  ghost: 'text-neutral-600 hover:text-neutral-900',
} as const;
type Variant = keyof typeof variants;

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ComponentProps<'button'> & { variant?: Variant }): JSX.Element {
  return <button className={`${base} ${variants[variant]} ${className}`} {...props} />;
}

export function LinkButton({
  variant = 'primary',
  className = '',
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }): JSX.Element {
  return <Link className={`${base} ${variants[variant]} ${className}`} {...props} />;
}

export function Field({
  label,
  error,
  ...props
}: ComponentProps<'input'> & { label: string; error?: string }): JSX.Element {
  return (
    <label className="block space-y-1">
      <span className="text-sm text-neutral-600">{label}</span>
      <input
        className="w-full rounded-xl border border-neutral-300 px-4 py-3 text-base outline-none focus:border-neutral-900"
        {...props}
      />
      {error !== undefined && error !== '' ? (
        <span className="text-sm text-red-600">{error}</span>
      ) : null}
    </label>
  );
}

export function Card({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}): JSX.Element {
  return (
    <div className={`rounded-2xl border border-neutral-200 bg-white p-5 ${className}`}>
      {children}
    </div>
  );
}

export function ErrorText({ children }: { children?: ReactNode }): JSX.Element | null {
  // Nothing to say: no alert box.
  if (
    children === undefined ||
    children === null ||
    children === false ||
    children === '' ||
    children === 0
  )
    return null;
  return (
    <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
      {children}
    </p>
  );
}

export function Spinner({ label = 'Cargando' }: { label?: string }): JSX.Element {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-8 text-neutral-500">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-900" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

/** Centered narrow column used by public and onboarding pages. `fill` centers it in the full screen height. */
export function Narrow({
  children,
  fill = true,
}: {
  children: ReactNode;
  fill?: boolean;
}): JSX.Element {
  const height = fill ? 'min-h-dvh justify-center' : '';
  return (
    <main className={`mx-auto flex w-full max-w-sm flex-col gap-6 px-5 py-10 ${height}`}>
      {children}
    </main>
  );
}
