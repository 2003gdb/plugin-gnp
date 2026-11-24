// Shared UI primitives: quiet, precise, comfortable touch targets. Feedback on press (.press).
import Link from 'next/link';
import type { ComponentProps, JSX, ReactNode } from 'react';

const base =
  'press inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/20';
const variants = {
  primary: 'bg-neutral-900 text-white shadow-sm hover:bg-neutral-800',
  secondary: 'border border-neutral-200 bg-white text-neutral-900 shadow-xs hover:bg-neutral-50',
  ghost: 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900',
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
      <span className="text-[13px] font-medium text-neutral-700">{label}</span>
      <input
        className="h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-[15px] shadow-xs outline-none transition-shadow placeholder:text-neutral-400 focus:border-neutral-400 focus:ring-4 focus:ring-neutral-900/5"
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
    <div className={`rounded-xl border border-neutral-200/80 bg-white p-5 ${className}`}>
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
    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-700">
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
