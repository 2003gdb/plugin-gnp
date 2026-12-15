'use client';

// Floating bottom-center undo toast (5s timer) for Momento 2 follow-up completions and notifications.
import { useEffect, useState, type JSX } from 'react';

export const UNDO_TOAST_MS = 5000;

/** A second action on the notice, e.g. "Siguiente: Fecha de pago →" in the review flow. */
export interface NextAction {
  readonly label: string;
  readonly run: () => void;
}

export interface ToastNotice {
  readonly id: number;
  readonly message: string;
  readonly undo?: (() => void) | undefined;
  readonly next?: NextAction | undefined;
}

export interface UndoToastController {
  readonly show: (message: string, undo?: () => void, next?: NextAction) => void;
  readonly runUndo: () => void;
  readonly runNext: () => void;
  readonly dispose: () => void;
}

/**
 * Keeps the latest toast notice in a mutable cell so `runUndo` clears state and invokes the undo
 * callback outside any React state updater (avoiding setState-in-render and Strict Mode double runs).
 */
export function createUndoToastController(deps: {
  readonly onChange: (next: ToastNotice | null) => void;
  readonly schedule: (callback: () => void, delayMs: number) => number;
  readonly cancel: (timerId: number) => void;
  readonly timeoutMs?: number | undefined;
}): UndoToastController {
  const noticeRef: { current: ToastNotice | null } = { current: null };
  let timerId: number | null = null;
  let nextId = 0;
  const timeoutMs = deps.timeoutMs ?? UNDO_TOAST_MS;

  function clearTimer(): void {
    if (timerId !== null) {
      deps.cancel(timerId);
      timerId = null;
    }
  }

  function show(message: string, undo?: () => void, next?: NextAction): void {
    clearTimer();
    nextId += 1;
    const notice: ToastNotice = { id: nextId, message, undo, next };
    noticeRef.current = notice;
    deps.onChange(notice);
    timerId = deps.schedule(() => {
      timerId = null;
      noticeRef.current = null;
      deps.onChange(null);
    }, timeoutMs);
  }

  function runUndo(): void {
    clearTimer();
    const undo = noticeRef.current?.undo;
    noticeRef.current = null;
    deps.onChange(null);
    undo?.();
  }

  function runNext(): void {
    clearTimer();
    const next = noticeRef.current?.next;
    noticeRef.current = null;
    deps.onChange(null);
    next?.run();
  }

  return { show, runUndo, runNext, dispose: clearTimer };
}

export function useUndoToast(timeoutMs = UNDO_TOAST_MS): {
  readonly notice: ToastNotice | null;
  readonly show: (message: string, undo?: () => void, next?: NextAction) => void;
  readonly runUndo: () => void;
  readonly runNext: () => void;
} {
  const [notice, setNotice] = useState<ToastNotice | null>(null);
  const [controller] = useState(() =>
    createUndoToastController({
      onChange: setNotice,
      timeoutMs,
      schedule: (callback, delayMs) => window.setTimeout(callback, delayMs),
      cancel: (timerId) => {
        window.clearTimeout(timerId);
      },
    }),
  );

  useEffect(
    () => () => {
      controller.dispose();
    },
    [controller],
  );

  return {
    notice,
    show: controller.show,
    runUndo: controller.runUndo,
    runNext: controller.runNext,
  };
}

export function UndoToast({
  notice,
  onUndo,
  onNext,
}: {
  readonly notice: ToastNotice | null;
  readonly onUndo: () => void;
  readonly onNext?: (() => void) | undefined;
}): JSX.Element {
  const visible = notice !== null;
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-5 left-1/2 z-40 inline-flex -translate-x-1/2 items-center gap-2.5 whitespace-nowrap rounded-[9px] bg-neutral-900 px-3.5 py-2 text-xs text-white shadow-[0_8px_20px_rgba(0,0,0,0.15)] transition-[opacity,transform] duration-180 ease-[var(--ease-fluid)] ${
        visible
          ? 'pointer-events-auto translate-y-0 opacity-100'
          : 'pointer-events-none translate-y-3 opacity-0'
      }`}
    >
      <span>{notice?.message ?? ''}</span>
      {notice?.undo !== undefined ? (
        <button
          type="button"
          onClick={onUndo}
          className="cursor-pointer border-0 bg-transparent text-xs font-semibold text-emerald-400 transition-[color] duration-120 hover:text-emerald-300"
        >
          Deshacer
        </button>
      ) : null}
      {notice?.next !== undefined && onNext !== undefined ? (
        <button
          type="button"
          onClick={onNext}
          className="cursor-pointer rounded-md border-0 bg-white/10 px-2 py-0.5 text-xs font-semibold text-white transition-[background-color] duration-120 hover:bg-white/20"
        >
          {notice.next.label}
        </button>
      ) : null}
    </div>
  );
}
