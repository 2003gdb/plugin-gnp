'use client';

// The new account's temporary password, shown once to the admin who created it so both can
// sign in together. The admin shares it; no email is promised until the platform has its own sender.
import { useEffect, useState, type JSX } from 'react';
import { CheckIcon, CopyIcon } from './icons';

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
    <div className="flex items-center gap-3">
      <span className="shrink-0 text-[13px] text-neutral-500">{label}</span>
      <span className="min-w-0 truncate text-[14px] text-neutral-900 tabular-nums select-all">
        {value}
      </span>
      <button
        type="button"
        aria-label={`Copiar ${label.toLowerCase()}`}
        title={copied ? 'Copiado' : `Copiar ${label.toLowerCase()}`}
        onClick={() => {
          void navigator.clipboard.writeText(value).then(() => {
            setCopied(true);
          });
        }}
        className={`press inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md hover:bg-neutral-100 ${
          copied ? 'text-emerald-600' : 'text-neutral-400 hover:text-neutral-800'
        }`}
      >
        {copied ? <CheckIcon /> : <CopyIcon />}
      </button>
    </div>
  );
}

/** Indented under the name, so it reads as part of that account's row. */
export function AccountAccess({ tempPassword }: { tempPassword: string }): JSX.Element {
  return (
    <div className="space-y-1 pr-4 pb-3 pl-14">
      <CopyValue label="Contraseña temporal" value={tempPassword} />
      <p className="pt-1 text-[13px] text-neutral-500">Compártele su correo y esta contraseña.</p>
    </div>
  );
}
