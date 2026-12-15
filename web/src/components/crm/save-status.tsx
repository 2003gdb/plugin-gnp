'use client';

// One save status for a whole panel: «Guardando…», «Guardado» (fades), or the error with «Reintentar».
// Every autosaved field reports here, so the agent always sees one honest answer.
import { createContext, use, useCallback, useMemo, useState } from 'react';
import type { JSX, ReactNode } from 'react';
import { redirectIfSignedOut } from '@/lib/signed-out';
import { logger } from '@/platform/logger';

type Result = { ok: true } | { ok: false; error: string };
type Save = (action: () => Promise<Result>) => Promise<void>;

interface Status {
  inFlight: number;
  failure: { message: string; action: () => Promise<Result> } | null;
  savedTick: number;
}

const SaveContext = createContext<{ status: Status; save: Save } | null>(null);

export function SaveStatusProvider({ children }: { children: ReactNode }): JSX.Element {
  const [status, setStatus] = useState<Status>({ inFlight: 0, failure: null, savedTick: 0 });

  const save = useCallback<Save>(async (action) => {
    setStatus((s) => ({ ...s, inFlight: s.inFlight + 1 }));
    let result: Result;
    try {
      result = await action();
    } catch (error) {
      logger.error('autosave_failed', { error });
      result = { ok: false, error: 'Revisa tu conexión.' };
    }
    if (!result.ok) void redirectIfSignedOut();
    setStatus((s) => ({
      inFlight: s.inFlight - 1,
      failure: result.ok ? null : { message: result.error, action },
      savedTick: result.ok ? s.savedTick + 1 : s.savedTick,
    }));
  }, []);

  const value = useMemo(() => ({ status, save }), [status, save]);
  return <SaveContext value={value}>{children}</SaveContext>;
}

/** The function each field calls to save. Works outside a provider too (saves without a status). */
export function useSave(): Save {
  const ctx = use(SaveContext);
  return (
    ctx?.save ??
    (async (action) => {
      await action();
    })
  );
}

export function useSaving(): boolean {
  return (use(SaveContext)?.status.inFlight ?? 0) > 0;
}

export function SaveIndicator(): JSX.Element | null {
  const ctx = use(SaveContext);
  if (ctx === null) return null;
  const { inFlight, failure, savedTick } = ctx.status;
  if (inFlight > 0) {
    return (
      <span role="status" className="ml-2 inline-block whitespace-nowrap text-xs text-neutral-500">
        Guardando…
      </span>
    );
  }
  if (failure !== null || savedTick === 0) return null;
  return (
    <span
      key={savedTick}
      role="status"
      className="saved-fade ml-2 inline-flex items-center gap-1 align-baseline whitespace-nowrap text-xs text-emerald-700"
    >
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        aria-hidden
      >
        <path d="m5 12 5 5L20 7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      Guardado
    </span>
  );
}

export function SaveError(): JSX.Element | null {
  const ctx = use(SaveContext);
  if (ctx === null || ctx.status.inFlight > 0 || ctx.status.failure === null) return null;
  const { failure } = ctx.status;
  return (
    <span role="alert" className="mb-3 flex flex-wrap items-center gap-x-2 text-xs text-red-700">
      No se guardó: {failure.message}
      <button
        type="button"
        onClick={() => {
          void ctx.save(failure.action);
        }}
        className="press rounded-md px-1.5 py-0.5 font-medium underline underline-offset-2 hover:bg-red-50"
      >
        Reintentar
      </button>
    </span>
  );
}
