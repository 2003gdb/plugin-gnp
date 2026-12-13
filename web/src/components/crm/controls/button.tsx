'use client';

// The CRM's buttons. Four looks, two sizes, nothing else:
//   primary    the one action that finishes the task (Confirmar, Revisar datos)
//   secondary  an action beside it (Subir archivo, Completar a…)
//   ghost      adding or a small tool (+ Otra póliza, Agregar auto)
//   link       a way back or out (← Documentos, Llenar a mano)
import type { ComponentProps, JSX, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'link';
export type ButtonSize = 'sm' | 'md';

const BASE =
  'press inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-700 disabled:pointer-events-none disabled:opacity-40 aria-disabled:pointer-events-none aria-disabled:opacity-40';
const VARIANTS: Readonly<Record<ButtonVariant, string>> = {
  primary: 'bg-neutral-900 text-white hover:bg-neutral-800',
  secondary: 'border border-neutral-200 bg-white text-neutral-900 hover:bg-neutral-50',
  ghost: 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900',
  link: 'text-neutral-600 underline underline-offset-2 hover:text-neutral-900',
};
const SIZES: Readonly<Record<ButtonSize, string>> = {
  sm: 'min-h-8 px-2.5 text-[13px]',
  md: 'min-h-9 px-3 text-sm',
};

/** The classes of a button, for elements that are not a <button> (a label around a file input). */
export function buttonClass(
  options: {
    variant?: ButtonVariant | undefined;
    size?: ButtonSize | undefined;
    block?: boolean | undefined;
  } = {},
): string {
  const { variant = 'secondary', size = 'md', block = false } = options;
  return `${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${block ? 'w-full' : ''}`;
}

export function Button({
  variant,
  size,
  block,
  icon,
  className = '',
  type = 'button',
  children,
  ...props
}: ComponentProps<'button'> & {
  variant?: ButtonVariant | undefined;
  size?: ButtonSize | undefined;
  block?: boolean | undefined;
  /** A line icon from icons.tsx, before the label. */
  icon?: ReactNode;
}): JSX.Element {
  return (
    <button
      type={type}
      className={`${buttonClass({ variant, size, block })} ${className}`}
      {...props}
    >
      {icon}
      {children}
    </button>
  );
}
