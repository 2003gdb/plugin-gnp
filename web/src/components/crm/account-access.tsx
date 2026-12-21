'use client';

// The new account's email and temporary password, shown to the admin who created it so both can
// sign in together. The same data goes to the person by email.
import { useEffect, useState, type JSX } from 'react';
import { CheckIcon, CopyIcon } from './icons';

// No 0/O, 1/l/I: the password is read aloud or typed from the screen.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function temporaryPassword(length = 10): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length] ?? '').join('');
}

function CopyValue({ label, value }: { label: string; value: string }): JSX.Element {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => {
      setCopied(false);
    }, 1500);
    return () => {
      clearTimeout(timer);
    };
  }, [copied]);

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-medium text-neutral-600">{label}</p>
        <p className="truncate font-mono text-[14px] text-neutral-900 tabular-nums">{value}</p>
      </div>
      <button
        type="button"
        aria-label={`Copiar ${label.toLowerCase()}`}
        title={copied ? 'Copiado' : `Copiar ${label.toLowerCase()}`}
        onClick={() => {
          void navigator.clipboard.writeText(value).then(() => {
            setCopied(true);
          });
        }}
        className={`press inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md hover:bg-neutral-100 ${
          copied ? 'text-emerald-600' : 'text-neutral-500 hover:text-neutral-900'
        }`}
      >
        {copied ? <CheckIcon /> : <CopyIcon />}
      </button>
    </div>
  );
}

export function AccountAccess({
  email,
  password,
}: {
  email: string;
  password: string;
}): JSX.Element {
  return (
    <div className="mx-4 mb-3 space-y-2.5 rounded-lg bg-neutral-50 px-3 py-2.5 ring-1 ring-inset ring-neutral-200/80">
      <CopyValue label="Correo" value={email} />
      <CopyValue label="Contraseña temporal" value={password} />
      <p className="text-[13px] text-neutral-500">También le llegó por correo.</p>
    </div>
  );
}
