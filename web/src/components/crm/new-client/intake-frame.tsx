'use client';

import { useEffect, useId, useRef, type JSX, type ReactNode } from 'react';
import { CheckIcon, ChevronIcon, CloseIcon, IconButton } from '../icons';
import { useModalDialog } from '../drawer-focus';
import { Button } from '../controls/button';
import type { IntakeMode, IntakeStep } from './intake-flow';

const SIDE_PANEL =
  'panel-in fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-none border-0 bg-white p-0 shadow-[-12px_0_40px_rgba(0,0,0,0.08)] backdrop:bg-neutral-900/15 sm:inset-y-2 sm:right-2 sm:h-[calc(100dvh-1rem)] sm:w-[min(640px,calc(100vw-2rem))] sm:rounded-xl sm:border sm:border-neutral-200/80';
const CENTERED_MODAL =
  'scrim-in fixed inset-0 m-auto h-dvh max-h-dvh w-full max-w-none overflow-hidden border-0 bg-white p-0 text-neutral-900 shadow-xl backdrop:bg-neutral-900/25 sm:h-fit sm:max-h-[calc(100dvh-2rem)] sm:w-[min(600px,calc(100vw-2rem))] sm:rounded-xl sm:border sm:border-neutral-200';

/** The native dialog keeps focus within the intake and returns it to the trigger on close. */
export function DialogFrame(props: {
  saving: boolean;
  onClose: () => void;
  children: ReactNode;
  title: string;
  focusOnChange?: string;
  centered?: boolean;
  progress?: ReactNode;
  footer?: ReactNode;
}): JSX.Element {
  const dialog = useModalDialog();
  const titleId = useId();
  const title = useRef<HTMLHeadingElement>(null);
  const { focusOnChange } = props;

  useEffect(() => {
    if (focusOnChange !== undefined) title.current?.focus();
  }, [focusOnChange]);
  const centered = props.centered === true;
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-modal="true"
      onCancel={(event) => {
        event.stopPropagation();
        event.preventDefault();
        if (!props.saving) props.onClose();
      }}
      className={centered ? CENTERED_MODAL : SIDE_PANEL}
    >
      <div
        className={
          centered
            ? 'flex h-dvh flex-col sm:h-auto sm:max-h-[calc(100dvh-2rem)]'
            : 'flex h-full flex-col'
        }
      >
        <header className="flex shrink-0 items-center gap-3 px-5 pt-5 pb-3">
          <h2
            id={titleId}
            ref={title}
            tabIndex={focusOnChange === undefined ? undefined : -1}
            aria-live={centered ? 'polite' : undefined}
            className="flex-1 text-[19px] font-semibold outline-none"
          >
            {props.title}
          </h2>
          <IconButton label="Cerrar" disabled={props.saving} onClick={props.onClose}>
            <CloseIcon />
          </IconButton>
        </header>
        {props.progress}
        <div className="min-h-0 flex-1 overflow-y-auto px-5">{props.children}</div>
        {props.footer}
      </div>
    </dialog>
  );
}

interface FooterProps {
  step: IntakeStep;
  mode: IntakeMode;
  error: string | undefined;
  waiting: string | undefined;
  locked: boolean;
  saving: boolean;
  showBack: boolean;
  blockAdvance: boolean;
  nextLabel: string | undefined;
  savedId: string | undefined;
  onBack: () => void;
  onNext: () => void;
  onCloseSaved: () => void;
  onView: (id: string) => void;
}

export function IntakeFooter(props: FooterProps): JSX.Element {
  const { savedId } = props;
  return (
    <footer className="shrink-0 space-y-2 border-t border-neutral-200 px-5 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
      {props.error === undefined ? null : (
        <p className="text-sm text-red-700" role="alert">
          {props.error}
        </p>
      )}
      {props.waiting === undefined ? null : (
        <p role="status" className="text-xs text-neutral-600">
          {props.waiting}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {savedId !== undefined ? (
          <>
            <Button variant="ghost" onClick={props.onCloseSaved}>
              Cerrar
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                props.onView(savedId);
              }}
            >
              Ver ficha
            </Button>
          </>
        ) : (
          <>
            {props.showBack ? (
              <Button
                variant="ghost"
                disabled={props.locked}
                onClick={props.onBack}
                icon={
                  <span className="rotate-180">
                    <ChevronIcon />
                  </span>
                }
              >
                Atrás
              </Button>
            ) : (
              <span />
            )}
            <AdvanceButton {...props} />
          </>
        )}
      </div>
    </footer>
  );
}

function AdvanceButton(props: FooterProps): JSX.Element | null {
  if (props.nextLabel === undefined) return null;
  if (props.step === 'review' && props.nextLabel === 'Guardar')
    return (
      <Button
        variant="primary"
        disabled={props.locked || props.blockAdvance}
        onClick={props.onNext}
        icon={<CheckIcon />}
      >
        {props.saving
          ? 'Guardando…'
          : props.mode === 'policy'
            ? 'Guardar póliza'
            : 'Guardar cliente'}
      </Button>
    );
  return (
    <Button variant="primary" disabled={props.locked || props.blockAdvance} onClick={props.onNext}>
      {props.nextLabel}
      <ChevronIcon />
    </Button>
  );
}
