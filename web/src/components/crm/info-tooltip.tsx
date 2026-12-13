'use client';

import { useId, useLayoutEffect, useRef, useState, type JSX, type ReactNode } from 'react';

type Alignment = 'center' | 'left' | 'right';

function positionTooltip(trigger: HTMLElement, tooltip: HTMLElement, align: Alignment): void {
  const bounds = trigger.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = tooltip;
  const gutter = 8;
  const availableWidth = document.documentElement.clientWidth;
  const start = {
    left: bounds.left,
    center: bounds.left + (bounds.width - width) / 2,
    right: bounds.right - width,
  }[align];
  const above = bounds.top - height >= gutter || bounds.top > window.innerHeight - bounds.bottom;
  const top = above ? bounds.top - height : bounds.bottom;
  tooltip.style.left = `${String(Math.max(gutter, Math.min(start, availableWidth - width - gutter)))}px`;
  tooltip.style.top = `${String(Math.max(gutter, Math.min(top, window.innerHeight - height - gutter)))}px`;
  tooltip.style.paddingTop = above ? '0' : '6px';
  tooltip.style.paddingBottom = above ? '6px' : '0';
}

export function InfoTooltip({
  align = 'center',
  className = '',
  content,
  children,
}: {
  readonly align?: Alignment | undefined;
  readonly className?: string | undefined;
  readonly content: ReactNode;
  readonly children: (descriptionId: string) => ReactNode;
}): JSX.Element {
  const id = useId();
  const anchor = useRef<HTMLSpanElement>(null);
  const popup = useRef<HTMLSpanElement>(null);
  const hovering = useRef(false);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const trigger = anchor.current;
    const tooltip = popup.current;
    if (!open || trigger === null || tooltip === null) return;

    tooltip.showPopover();
    const reposition = (): void => {
      positionTooltip(trigger, tooltip, align);
    };
    reposition();

    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting === false) setOpen(false);
    });
    observer.observe(trigger);
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
      tooltip.hidePopover();
    };
  }, [align, open]);

  return (
    <span
      ref={anchor}
      className={`inline-flex shrink-0 ${className}`}
      onPointerEnter={(event) => {
        if (event.pointerType === 'touch') return;
        hovering.current = true;
        setOpen(true);
      }}
      onPointerLeave={(event) => {
        hovering.current = false;
        if (!event.currentTarget.contains(document.activeElement)) setOpen(false);
      }}
      onFocus={() => {
        setOpen(true);
      }}
      onBlur={() => {
        if (!hovering.current) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return;
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }}
    >
      {children(id)}
      <span
        ref={popup}
        id={id}
        role="tooltip"
        popover="manual"
        className="fixed inset-auto m-0 w-44 max-w-[calc(100vw-1rem)] overflow-visible border-0 bg-transparent px-0 pb-1.5 text-left sm:w-56"
      >
        <span className="block rounded-md bg-neutral-900 px-2.5 py-2 text-xs leading-snug font-normal text-white shadow-md">
          {content}
        </span>
      </span>
    </span>
  );
}
