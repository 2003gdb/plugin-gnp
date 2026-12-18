'use client';

import { useRouter } from 'next/navigation';
import { useId, useLayoutEffect, useRef, useState, type JSX, type ReactNode } from 'react';
import { Button } from '../controls/button';
import { UploadButton } from '../carrier-import/upload-button';
import { ChevronIcon, PlusIcon, PolicyIcon, UploadIcon } from '../icons';
import type { IntakeMode } from './intake-flow';
import { IntakeWizard } from './intake-wizard';

export function ClientsHeaderActions(props: {
  viewAs: string | undefined;
  onOpenReports: (() => void) | undefined;
  /** Where the client's card opens: the list page with ?cliente=<id>. */
  cardHref: (id: string) => string;
}): JSX.Element {
  const router = useRouter();
  const [mode, setMode] = useState<IntakeMode>();
  return (
    <>
      <div className="hidden shrink-0 items-center gap-2 @min-[32rem]:flex">
        {props.onOpenReports === undefined ? null : <UploadButton onOpen={props.onOpenReports} />}
        <Button
          variant="secondary"
          icon={<PlusIcon />}
          aria-haspopup="dialog"
          onClick={() => {
            setMode('client');
          }}
        >
          Nuevo cliente
        </Button>
        <Button
          variant="primary"
          icon={<PolicyIcon />}
          aria-haspopup="dialog"
          onClick={() => {
            setMode('policy');
          }}
        >
          Subir póliza
        </Button>
      </div>
      <CompactActions onIntake={setMode} onOpenReports={props.onOpenReports} />
      {mode !== undefined ? (
        <IntakeWizard
          mode={mode}
          viewAs={props.viewAs}
          onClose={() => {
            setMode(undefined);
          }}
          onCloseSaved={() => {
            setMode(undefined);
            router.refresh();
          }}
          onView={(id) => {
            setMode(undefined);
            router.push(props.cardHref(id));
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}

function CompactActions(props: {
  onIntake: (mode: IntakeMode) => void;
  onOpenReports: (() => void) | undefined;
}): JSX.Element {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const anchor = button.current;
    const popover = panel.current;
    if (!open || anchor === null || popover === null) return;
    const position = (): void => {
      if (anchor.getClientRects().length === 0) {
        popover.hidePopover();
        return;
      }
      positionActions(anchor, popover);
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(anchor);
    window.addEventListener('scroll', position, true);
    window.addEventListener('resize', position);
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', position, true);
      window.removeEventListener('resize', position);
    };
  }, [open]);

  function choose(action: () => void): void {
    panel.current?.hidePopover();
    button.current?.focus({ preventScroll: true });
    action();
  }

  const { onOpenReports } = props;
  return (
    <div className="shrink-0 @min-[32rem]:hidden">
      <Button ref={button} variant="secondary" popoverTarget={id} aria-expanded={open}>
        Acciones
        <span className="rotate-90 text-neutral-600">
          <ChevronIcon />
        </span>
      </Button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        role="group"
        aria-label="Acciones de clientes"
        onToggle={(event) => {
          setOpen(event.newState === 'open');
        }}
        className={`fixed inset-auto m-0 max-h-[calc(100dvh-1rem)] w-48 max-w-[calc(100vw-1rem)] overflow-auto rounded-lg border border-neutral-200 bg-white p-1 shadow-lg ${open ? '' : 'invisible'}`}
      >
        <ActionItem
          icon={<PlusIcon />}
          onClick={() => {
            choose(() => {
              props.onIntake('client');
            });
          }}
        >
          Nuevo cliente
        </ActionItem>
        <ActionItem
          icon={<PolicyIcon />}
          onClick={() => {
            choose(() => {
              props.onIntake('policy');
            });
          }}
        >
          Subir póliza
        </ActionItem>
        {onOpenReports === undefined ? null : (
          <ActionItem
            icon={<UploadIcon />}
            onClick={() => {
              choose(onOpenReports);
            }}
          >
            Subir reportes
          </ActionItem>
        )}
      </div>
    </div>
  );
}

function ActionItem(props: {
  icon: ReactNode;
  children: ReactNode;
  onClick: () => void;
}): JSX.Element {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      className="flex min-h-10 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm font-medium text-neutral-800 hover:bg-neutral-100 focus-visible:bg-neutral-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-neutral-700"
      onClick={props.onClick}
    >
      {props.icon}
      {props.children}
    </button>
  );
}

function positionActions(anchor: HTMLElement, panel: HTMLDivElement): void {
  const { right, top, bottom } = anchor.getBoundingClientRect();
  const { clientWidth, clientHeight } = document.documentElement;
  const inset = 8;
  const gap = 6;
  const below = bottom + gap;
  const above = top - gap - panel.offsetHeight;
  const x = Math.max(
    inset,
    Math.min(right - panel.offsetWidth, clientWidth - panel.offsetWidth - inset),
  );
  const y = below + panel.offsetHeight + inset <= clientHeight ? below : Math.max(inset, above);
  panel.style.left = `${String(x)}px`;
  panel.style.top = `${String(y)}px`;
}
