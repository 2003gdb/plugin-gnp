// Small gender mark beside a policy holder's name; neutral person when unknown.
import type { JSX } from 'react';

export function GenderIcon({ gender }: { readonly gender: string | null | undefined }): JSX.Element {
  if (gender === 'femenino') {
    return (
      <svg
        width="13"
        height="13"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-label="Mujer"
        className="inline-block shrink-0 text-pink-500"
      >
        <title>Mujer</title>
        <circle cx="8" cy="5.5" r="3.5" />
        <path d="M8 9v5.5M5.5 12h5" />
      </svg>
    );
  }
  if (gender === 'masculino') {
    return (
      <svg
        width="13"
        height="13"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-label="Hombre"
        className="inline-block shrink-0 text-sky-600"
      >
        <title>Hombre</title>
        <circle cx="6.5" cy="9.5" r="3.5" />
        <path d="M9.2 6.8 13.5 2.5M10 2.5h3.5V6" />
      </svg>
    );
  }
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-label="Familiar"
      className="inline-block shrink-0 text-neutral-400"
    >
      <title>Contratante</title>
      <circle cx="8" cy="5.5" r="2.5" />
      <path d="M3.5 13.5a4.5 4.5 0 0 1 9 0" />
    </svg>
  );
}
